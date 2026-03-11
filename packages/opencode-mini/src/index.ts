import type { Hooks, ToolDefinition } from "@opencode-ai/plugin"
import { Session } from "opencode/session"
import { SessionPrompt } from "opencode/session/prompt"
import { Bus } from "opencode/bus"
import { Instance } from "opencode/project/instance"
import { InstanceBootstrap } from "opencode/project/bootstrap"
import { Plugin } from "opencode/plugin"
import { Config } from "opencode/config/config"
import type { MessageV2 } from "opencode/session/message-v2"
import type { BusEvent } from "opencode/bus/bus-event"
import { Log } from "opencode/util/log"
import { copilotFetch, TOKEN_HEADER, BASE_URL, models as copilotModels } from "./copilot"

type Credentials = {
  providerID: string
  token: string
}

type CopilotConfig = {
  provider?: string
  models?: Record<string, Record<string, any>>
}

export function create(opts: { directory: string; copilot?: CopilotConfig; logLevel?: Log.Level }) {
  const dir = opts.directory
  const creds = new Map<string, Credentials>()
  const sessions = new Map<string, string>()
  const copilot = opts.copilot
  const copilotID = copilot?.provider ?? "copilot"
  let ready = false

  function wrap<T>(fn: () => T) {
    return Instance.provide({
      directory: dir,
      init: InstanceBootstrap,
      fn,
    })
  }

  async function init() {
    if (ready) return
    await Log.init({ print: true, level: opts.logLevel ?? "ERROR" })
    await wrap(async () => {
      // Register copilot provider via config mutation before Provider.state() runs
      if (copilot !== undefined) {
        const config = await Config.get()
        const fetched = await copilotModels()
        const merged = { ...fetched, ...(copilot.models ?? {}) }
        config.provider = config.provider ?? {}
        config.provider[copilotID] = {
          name: "Copilot",
          npm: "@ai-sdk/github-copilot",
          models: merged,
          options: {
            apiKey: "",
            baseURL: BASE_URL,
            fetch: copilotFetch,
          },
        }
      }

      const hooks = await Plugin.list()
      hooks.push({
        "chat.headers": async (input, output) => {
          const uid = sessions.get(input.sessionID)
          if (!uid) return
          const cred = creds.get(uid)
          if (!cred) return
          if (cred.providerID !== input.model.providerID) return
          if (cred.providerID === copilotID) {
            output.headers[TOKEN_HEADER] = cred.token
          } else {
            output.headers["Authorization"] = "Bearer " + cred.token
          }
        },
      })
    })
    ready = true
  }

  return {
    init,

    credentials: {
      set(id: string, value: Credentials) {
        creds.set(id, value)
      },
      remove(id: string) {
        creds.delete(id)
      },
    },

    session: {
      create(input?: { parentID?: string; title?: string }) {
        return wrap(() => Session.create(input))
      },
      get(id: string) {
        return wrap(() => Session.get(id))
      },
      list() {
        return wrap(() => [...Session.list()])
      },
      messages(id: string, limit?: number) {
        return wrap(() => Session.messages({ sessionID: id, limit }))
      },
    },

    async prompt(input: {
      sessionID: string
      parts: SessionPrompt.PromptInput["parts"]
      model?: { providerID: string; modelID: string }
      userId?: string
      system?: string
      agent?: string
    }) {
      if (input.userId) sessions.set(input.sessionID, input.userId)
      try {
        return await wrap(() =>
          SessionPrompt.prompt({
            sessionID: input.sessionID,
            parts: input.parts,
            model: input.model,
            system: input.system,
            agent: input.agent,
          }),
        )
      } finally {
        sessions.delete(input.sessionID)
      }
    },

    cancel(sessionID: string) {
      return wrap(() => SessionPrompt.cancel(sessionID))
    },

    subscribe<D extends BusEvent.Definition>(
      event: D,
      handler: (payload: { type: D["type"]; properties: any }) => void,
    ) {
      return wrap(() => Bus.subscribe(event, handler))
    },

    subscribeAll(handler: (event: any) => void) {
      return wrap(() => Bus.subscribeAll(handler))
    },

    tools: {
      register(name: string, definition: ToolDefinition) {
        return wrap(async () => {
          const hooks = await Plugin.list()
          hooks.push({ tool: { [name]: definition } })
        })
      },
    },

    dispose() {
      return wrap(() => Instance.dispose())
    },
  }
}

export type MiniInstance = ReturnType<typeof create>

export { Session } from "opencode/session"
export { SessionPrompt } from "opencode/session/prompt"
export { Bus } from "opencode/bus"
export { BusEvent } from "opencode/bus/bus-event"
export { MessageV2 } from "opencode/session/message-v2"
export { tool } from "@opencode-ai/plugin"
export type { Hooks, ToolDefinition, ToolContext } from "@opencode-ai/plugin"
