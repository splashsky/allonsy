import assert from "node:assert/strict"
import test from "node:test"
import plugin, { DEFAULT_EXPANSION, DEFAULT_INVARIANTS, DEFAULT_TRIGGERS } from "../src/index.ts"

type HookEvent = {
  system: Array<{ type: "text"; text: string }>
  messages: Array<{ role: string; content: Array<{ type: string; text: string }> }>
}
type HookCallback = (event: HookEvent) => void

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

test("injects cached baseline invariants in context and expands triggers across hooks", async () => {
  assert.equal(plugin.id, "allonsy")

  const { ctx, hooks, disposed } = createMockContext()
  const cleanup = await plugin.setup(ctx)

  assert.deepEqual([...hooks.keys()].sort(), ["compaction", "context", "generate"])

  for (const name of ["context", "compaction", "generate"]) {
    const event: HookEvent = {
      system: [],
      messages: [{ role: "user", content: [{ type: "text", text: "Ship it. allons-y! laconic!" }] }],
    }
    hooks.get(name)?.(event)
    assert.equal(
      event.messages[0].content[0].text,
      `Ship it. ${DEFAULT_EXPANSION} ${DEFAULT_TRIGGERS["laconic!"]}`,
    )
    if (name === "context") {
      assert.deepEqual(event.system, [{ type: "text", text: DEFAULT_INVARIANTS }])
    } else {
      assert.deepEqual(event.system, [])
    }
  }

  const allEvent: HookEvent = {
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Build the engine. carte blanche!" }] }],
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

test("supports disabling or overriding baseline invariants and custom triggers", async () => {
  const disabled = createMockContext({ invariants: false })
  await plugin.setup(disabled.ctx)
  const disabledEvent: HookEvent = {
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
  }
  disabled.hooks.get("context")?.(disabledEvent)
  assert.deepEqual(disabledEvent.system, [])

  const custom = createMockContext({
    invariants: "Custom system invariants.",
    triggers: {
      "geronimo!": "Go fast and stay clean.",
    },
    trigger: "fantastic!",
    expansion: "Keep it joyful.",
  })
  await plugin.setup(custom.ctx)

  const customEvent: HookEvent = {
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Geronimo! Fantastic! allons-y!" }] }],
  }
  custom.hooks.get("context")?.(customEvent)
  assert.deepEqual(customEvent.system, [{ type: "text", text: "Custom system invariants." }])
  assert.equal(
    customEvent.messages[0].content[0].text,
    `Go fast and stay clean. Keep it joyful. ${DEFAULT_EXPANSION}`,
  )
})
