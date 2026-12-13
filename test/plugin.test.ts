import assert from "node:assert/strict"
import test from "node:test"
import plugin, { DEFAULT_EXPANSION, DEFAULT_TRIGGERS } from "../src/index.ts"

type HookCallback = (event: {
  messages: Array<{ role: string; content: Array<{ type: string; text: string }> }>
}) => void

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

test("registers context, compaction, and generate hooks with default triggers and trigger-all", async () => {
  assert.equal(plugin.id, "allonsy")

  const { ctx, hooks, disposed } = createMockContext()
  const cleanup = await plugin.setup(ctx)

  assert.deepEqual([...hooks.keys()].sort(), ["compaction", "context", "generate"])

  for (const name of ["context", "compaction", "generate"]) {
    const event = {
      messages: [{ role: "user", content: [{ type: "text", text: "Ship it. allons-y! laconic!" }] }],
    }
    hooks.get(name)?.(event)
    assert.equal(
      event.messages[0].content[0].text,
      `Ship it. ${DEFAULT_EXPANSION} ${DEFAULT_TRIGGERS["laconic!"]}`,
    )
  }

  const allEvent = {
    messages: [{ role: "user", content: [{ type: "text", text: "Build the engine. carte blance!" }] }],
  }
  hooks.get("context")?.(allEvent)
  assert.equal(
    allEvent.messages[0].content[0].text,
    `Build the engine. ${Object.values(DEFAULT_TRIGGERS).join(" ")}`,
  )

  assert.equal(typeof cleanup, "function")
  await cleanup?.()
  assert.deepEqual(disposed.sort(), ["compaction", "context", "generate"])
})

test("respects custom triggers map and single trigger/expansion options", async () => {
  const { ctx, hooks } = createMockContext({
    triggers: {
      "geronimo!": "Go fast and stay clean.",
    },
    trigger: "fantastic!",
    expansion: "Keep it joyful.",
  })
  await plugin.setup(ctx)

  const event = {
    messages: [{ role: "user", content: [{ type: "text", text: "Geronimo! Fantastic! allons-y!" }] }],
  }
  hooks.get("context")?.(event)
  assert.equal(
    event.messages[0].content[0].text,
    `Go fast and stay clean. Keep it joyful. ${DEFAULT_EXPANSION}`,
  )
})
