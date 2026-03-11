/**
 * opencode-mini usage examples
 *
 * Run with: bun run packages/opencode-mini/examples/basic.ts
 */
import { create, tool, Session } from "../src/index"

// ---------------------------------------------------------------------------
// Create an instance with copilot enabled
// ---------------------------------------------------------------------------

const mini = create({ directory: process.cwd(), copilot: {} })
await mini.init()

// ---------------------------------------------------------------------------
// Multi-tenant copilot: each user brings their own GitHub OAuth token
// ---------------------------------------------------------------------------

mini.credentials.set("user-alice", {
  providerID: "copilot",
  token: "gho_alice-github-oauth-token",
})

mini.credentials.set("user-bob", {
  providerID: "copilot",
  token: "gho_bob-github-oauth-token",
})

const session = await mini.session.create({ title: "Shared session" })

// Alice sends a message routed through copilot with her token
await mini.prompt({
  sessionID: session.id,
  parts: [{ type: "text", text: "Hello from Alice" }],
  userId: "user-alice",
  model: { providerID: "copilot", modelID: "claude-sonnet-4-20250514" },
})

// Bob continues the same conversation with his own token
await mini.prompt({
  sessionID: session.id,
  parts: [{ type: "text", text: "Hello from Bob" }],
  userId: "user-bob",
  model: { providerID: "copilot", modelID: "gpt-4o" },
})

// Retrieve conversation history
const messages = await mini.session.messages(session.id)
for (const msg of messages) {
  console.log(`[${msg.info.role}]`, msg.parts.length, "parts")
}

// Remove credentials when a user logs out
mini.credentials.remove("user-alice")

// ---------------------------------------------------------------------------
// API-key providers work too (Anthropic, OpenAI, etc.)
// ---------------------------------------------------------------------------

mini.credentials.set("user-carol", {
  providerID: "anthropic",
  token: "sk-ant-carol-key",
})

await mini.prompt({
  sessionID: session.id,
  parts: [{ type: "text", text: "Hello from Carol" }],
  userId: "user-carol",
  model: { providerID: "anthropic", modelID: "claude-sonnet-4-20250514" },
})

// ---------------------------------------------------------------------------
// Custom copilot model list
// ---------------------------------------------------------------------------

const custom = create({
  directory: process.cwd(),
  copilot: {
    provider: "my-copilot",
    models: {
      "claude-sonnet-4-20250514": { name: "Claude Sonnet 4", limit: { context: 200000, output: 16384 } },
      "gpt-4o": { name: "GPT-4o", limit: { context: 128000, output: 16384 } },
    },
  },
})

// ---------------------------------------------------------------------------
// Custom tools
// ---------------------------------------------------------------------------

await mini.tools.register(
  "current_time",
  tool({
    description: "Returns the current date and time",
    args: {},
    async execute() {
      return new Date().toISOString()
    },
  }),
)

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

const unsub = await mini.subscribeAll((event) => {
  console.log("Event:", event.type)
})

await mini.subscribe(Session.Event.Created, (event) => {
  console.log("Session created:", event.properties.info.id)
})

unsub()

// ---------------------------------------------------------------------------
// Cancel
// ---------------------------------------------------------------------------

const long = await mini.session.create({ title: "Cancellable" })

const pending = mini.prompt({
  sessionID: long.id,
  parts: [{ type: "text", text: "Write a very long essay about the history of computing" }],
  userId: "user-bob",
  model: { providerID: "copilot", modelID: "gpt-4o" },
})

setTimeout(() => mini.cancel(long.id), 2000)
await pending.catch(() => console.log("Prompt cancelled"))

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------

await mini.dispose()
