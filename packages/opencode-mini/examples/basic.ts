/**
 * opencode-mini usage examples
 *
 * Run with: bun run packages/opencode-mini/examples/basic.ts
 */
import { create, tool, Session } from "../src/index"

// 1. Create an instance pointed at your project directory
const mini = create({ directory: process.cwd() })

// 2. Bootstrap opencode (loads plugins, DB, tools, etc.)
await mini.init()

// 3. Create a session
const session = await mini.session.create({ title: "My first session" })
console.log("Created session:", session.id)

// 4. Send a message and get the assistant response
const response = await mini.prompt({
  sessionID: session.id,
  parts: [{ type: "text", text: "What files are in the current directory?" }],
})
console.log("Assistant responded with", response.parts.length, "parts")

// 5. Retrieve conversation history
const messages = await mini.session.messages(session.id)
for (const msg of messages) {
  console.log(`[${msg.info.role}]`, msg.parts.length, "parts")
}

// 6. List all sessions
const all = await mini.session.list()
console.log("Total sessions:", all.length)

// 7. Restore a session by ID
const restored = await mini.session.get(session.id)
console.log("Restored session:", restored.title)

// ---------------------------------------------------------------------------
// Multi-tenant: per-user API credentials
// ---------------------------------------------------------------------------

// Register credentials for different users
mini.credentials.set("user-alice", {
  providerID: "anthropic",
  apiKey: "sk-ant-alice-key",
})
mini.credentials.set("user-bob", {
  providerID: "openai",
  apiKey: "sk-bob-key",
})

// Each prompt specifies which user's credentials to use.
// Credentials are scoped to the prompt lifetime only — different users
// can take turns in the same session, each using their own API key.
const shared = await mini.session.create({ title: "Shared session" })

// Alice sends a message (uses her Anthropic key)
await mini.prompt({
  sessionID: shared.id,
  parts: [{ type: "text", text: "Hello from Alice" }],
  userId: "user-alice",
  model: { providerID: "anthropic", modelID: "claude-sonnet-4-20250514" },
})

// Bob continues the same conversation (uses his OpenAI key)
await mini.prompt({
  sessionID: shared.id,
  parts: [{ type: "text", text: "Hello from Bob" }],
  userId: "user-bob",
  model: { providerID: "openai", modelID: "gpt-4o" },
})

// Remove credentials when a user logs out
mini.credentials.remove("user-alice")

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
// Event subscription
// ---------------------------------------------------------------------------

// Subscribe to all events (raw bus)
const unsub = await mini.subscribeAll((event) => {
  console.log("Event:", event.type)
})

// Subscribe to specific events
await mini.subscribe(Session.Event.Created, (event) => {
  console.log("Session created:", event.properties.info.id)
})

// Unsubscribe when done
unsub()

// ---------------------------------------------------------------------------
// Cancel an in-progress prompt
// ---------------------------------------------------------------------------

const long = await mini.session.create({ title: "Cancellable" })

// Start a prompt in the background
const pending = mini.prompt({
  sessionID: long.id,
  parts: [{ type: "text", text: "Write a very long essay about the history of computing" }],
})

// Cancel it after 2 seconds
setTimeout(() => mini.cancel(long.id), 2000)
await pending.catch(() => console.log("Prompt cancelled"))

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------

await mini.dispose()
