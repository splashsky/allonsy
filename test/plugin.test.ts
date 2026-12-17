import assert from "node:assert/strict"
import test from "node:test"
import plugin, {
  AllonsyRpc,
  DEFAULT_EXPANSION,
  DEFAULT_INVARIANTS,
  DEFAULT_TRIGGERS,
  ROLES_STORAGE_KEY,
  type AllonsyState,
} from "../src/index.ts"

type HookEvent = {
  system: Array<{ type: "text"; text: string }>
  messages: Array<{ role: string; content: Array<{ type: string; text: string }> }>
}
type HookCallback = (event: HookEvent) => Promise<void> | void
type RpcHandler = (input: unknown, context: { signal: AbortSignal; error: never }) => Promise<unknown>

function createMockContext(
  options: Record<string, unknown> = {},
  backingStore: Map<string, unknown> = new Map(),
) {
  const hooks = new Map<string, HookCallback>()
  const disposed: string[] = []
  const rpcHandlers = new Map<string, Record<string, RpcHandler>>()
  const emittedEvents: Array<{ name: string; data: unknown }> = []

  const ctx = {
    options,
    storage: {
      async get(key: string) {
        return backingStore.get(key)
      },
      async set(key: string, value: unknown) {
        backingStore.set(key, value)
      },
      async remove(key: string) {
        backingStore.delete(key)
      },
      async scan() {
        return { entries: [] }
      },
    },
    rpc: {
      async register(definition: { id: string }, handlers: Record<string, RpcHandler>) {
        rpcHandlers.set(definition.id, handlers)
        return {
          events: {
            async emit(name: string, data: unknown) {
              emittedEvents.push({ name, data })
            },
          },
          async dispose() {
            disposed.push(`rpc:${definition.id}`)
            rpcHandlers.delete(definition.id)
          },
        }
      },
    },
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

  return { ctx: ctx as never, hooks, disposed, rpcHandlers, emittedEvents, backingStore }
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
    await hooks.get(name)?.(event)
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
  await hooks.get("context")?.(allEvent)
  assert.equal(
    allEvent.messages[0].content[0].text,
    `Build the engine. ${Object.values(DEFAULT_TRIGGERS).join(" ")}`,
  )

  assert.equal(typeof cleanup, "function")
  await cleanup?.()
  assert.deepEqual(disposed.sort(), ["compaction", "context", "generate", `rpc:${AllonsyRpc.id}`])
})

test("supports disabling or overriding baseline invariants and custom triggers", async () => {
  const disabled = createMockContext({ invariants: false })
  await plugin.setup(disabled.ctx)
  const disabledEvent: HookEvent = {
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Hello" }] }],
  }
  await disabled.hooks.get("context")?.(disabledEvent)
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
  await custom.hooks.get("context")?.(customEvent)
  assert.deepEqual(customEvent.system, [{ type: "text", text: "Custom system invariants." }])
  assert.equal(
    customEvent.messages[0].content[0].text,
    `Go fast and stay clean. Keep it joyful. ${DEFAULT_EXPANSION}`,
  )
})

test("updates role models dynamically via RPC, persists to storage, and syncs across instances", async () => {
  const sharedStore = new Map<string, unknown>()
  const instanceA = createMockContext(
    {
      roles: {
        implementer: ["anthropic/claude-sonnet-4-5"],
      },
    },
    sharedStore,
  )
  const instanceB = createMockContext({}, sharedStore)

  await plugin.setup(instanceA.ctx)
  await plugin.setup(instanceB.ctx)

  const handlersA = instanceA.rpcHandlers.get(AllonsyRpc.id)
  assert.ok(handlersA)

  const callCtx = { signal: new AbortController().signal, error: undefined as never }
  const initialState = (await handlersA.getState({}, callCtx)) as AllonsyState
  assert.equal(initialState.custom, false)
  assert.deepEqual(initialState.roles.implementer, [{ id: "anthropic/claude-sonnet-4-5" }])

  const updatedState = (await handlersA.setRoles(
    {
      roles: {
        implementer: [
          { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
          { id: "opencode-go/deepseek-v4.1-flash#high", name: "DeepSeek V4.1 Flash 1214" },
        ],
        reviewer: [{ id: "openai/gpt-5", name: "GPT-5" }],
        problemSolver: [{ id: "anthropic/claude-opus-4-5", name: "Claude Opus 4.5" }],
      },
    },
    callCtx,
  )) as AllonsyState

  assert.equal(updatedState.custom, true)
  assert.ok(sharedStore.has(ROLES_STORAGE_KEY))
  assert.equal(instanceA.emittedEvents.length, 1)
  assert.equal(instanceA.emittedEvents[0].name, "updated")

  const eventB: HookEvent = {
    system: [],
    messages: [{ role: "user", content: [{ type: "text", text: "Ship it. allons-y! j'accuse!" }] }],
  }
  await instanceB.hooks.get("context")?.(eventB)
  assert.match(eventB.system[0].text, /Gemini 4 Neon `github-copilot\/gemini-4-neon`/)
  assert.match(eventB.system[0].text, /DeepSeek V4\.1 Flash 1214 `opencode-go\/deepseek-v4\.1-flash#high`/)
  assert.match(eventB.system[0].text, /GPT-5 `openai\/gpt-5`/)
  assert.match(eventB.system[0].text, /Claude Opus 4\.5 `anthropic\/claude-opus-4-5`/)
  assert.match(eventB.messages[0].content[0].text, /GPT-5 `openai\/gpt-5`/)
  assert.match(eventB.messages[0].content[0].text, /Claude Opus 4\.5 `anthropic\/claude-opus-4-5`/)

  const resetState = (await handlersA.resetRoles({}, callCtx)) as AllonsyState
  assert.equal(resetState.custom, false)
  assert.equal(sharedStore.has(ROLES_STORAGE_KEY), false)
  assert.deepEqual(resetState.roles.implementer, [{ id: "anthropic/claude-sonnet-4-5" }])
})
