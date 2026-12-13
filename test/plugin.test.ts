import assert from "node:assert/strict"
import test from "node:test"
import plugin, { DEFAULT_EXPANSION } from "../src/index.ts"

type HookCallback = (event: { messages: Array<{ role: string; content: Array<{ type: string; text: string }> }> }) => void

function createMockContext(options: Record<string, unknown> = {}) {
  const hooks = new Map<string, HookCallback>()
  const disposed: string[] = []

  const ctx = {
    options,
    session: {
      async hook(name: string, callback: HookCallback) {
        hooks.set(name, callback)
        return {
          async dispose() {
            disposed.push(name)
            hooks.delete(name)
          },
        }
      },
    },
  }

  return { ctx: ctx as never, hooks, disposed }
}

test("registers context, compaction, and generate hooks with default expansion", async () => {
  assert.equal(plugin.id, "allonsy")

  const { ctx, hooks, disposed } = createMockContext()
  const cleanup = await plugin.setup(ctx)

  assert.deepEqual([...hooks.keys()].sort(), ["compaction", "context", "generate"])

  for (const name of ["context", "compaction", "generate"]) {
    const event = {
      messages: [{ role: "user", content: [{ type: "text", text: "Ship it. allons-y!" }] }],
    }
    hooks.get(name)?.(event)
    assert.equal(event.messages[0].content[0].text, `Ship it. ${DEFAULT_EXPANSION}`)
  }

  assert.equal(typeof cleanup, "function")
  await cleanup?.()
  assert.deepEqual(disposed.sort(), ["compaction", "context", "generate"])
})

test("respects custom trigger and expansion options", async () => {
  const { ctx, hooks } = createMockContext({
    trigger: "geronimo!",
    expansion: "Go fast and stay clean.",
  })
  await plugin.setup(ctx)

  const event = {
    messages: [{ role: "user", content: [{ type: "text", text: "Geronimo! Let's build." }] }],
  }
  hooks.get("context")?.(event)
  assert.equal(event.messages[0].content[0].text, "Go fast and stay clean. Let's build.")
})
