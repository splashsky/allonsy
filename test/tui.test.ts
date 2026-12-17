import assert from "node:assert/strict"
import test from "node:test"
import {
  DEFAULT_ROLE_MODELS,
  buildDefaultTriggers,
  buildInvariants,
  cloneRoleModels,
  normalizeRoleModels,
  type RoleModels,
} from "../src/roles.ts"
import { AllonsyRpc, type AllonsyState } from "../src/rpc.ts"
import { openRoleMenu, setupTui } from "../src/menu.ts"

interface RecordedSelect {
  title: string
  options: Array<{ title: string; value: string; description?: string; footer?: string; category?: string }>
  actions?: Array<{ bind: string; title: string; onTrigger: (value?: string) => void }>
}

function makeState(roles: RoleModels, custom: boolean): AllonsyState {
  const normalized = cloneRoleModels(roles)
  return {
    roles: normalized,
    custom,
    invariantsEnabled: true,
    invariants: buildInvariants(normalized),
    triggers: buildDefaultTriggers(normalized),
  }
}

function createMockTuiContext(
  script: Array<(call: RecordedSelect) => string | undefined | { action: string; value?: string }>,
  options?: {
    promptReply?: string
    confirmReply?: boolean
    rpcError?: Error
  },
) {
  let state = makeState(DEFAULT_ROLE_MODELS, false)
  let step = 0
  const layers: Array<() => unknown> = []
  const toasts: Array<{ title?: string; message: string; variant?: string }> = []
  const alerts: Array<{ title: string; message: string }> = []
  const selects: RecordedSelect[] = []

  const rpcClient = {
    async getState() {
      if (options?.rpcError) throw options.rpcError
      return state
    },
    async setRoles(input: { roles: RoleModels }) {
      if (options?.rpcError) throw options.rpcError
      state = makeState(normalizeRoleModels(input.roles, { implementer: [], reviewer: [], problemSolver: [] }), true)
      return state
    },
    async resetRoles() {
      if (options?.rpcError) throw options.rpcError
      state = makeState(DEFAULT_ROLE_MODELS, false)
      return state
    },
  }

  const context = {
    options: {},
    location: { directory: "/tmp/project" },
    keymap: {
      layer(factory: () => unknown) {
        layers.push(factory)
      },
    },
    client: {
      rpc(def: { id: string }) {
        assert.equal(def.id, AllonsyRpc.id)
        return rpcClient
      },
    },
    data: {
      location: {
        default: () => ({ directory: "/tmp/project" }),
        provider: {
          sync: async () => undefined,
          list: () => [
            { id: "github-copilot", name: "GitHub Copilot" },
            { id: "opencode-go", name: "OpenCode Go" },
          ],
        },
        model: {
          sync: async () => undefined,
          list: () => [
            {
              id: "gemini-4-neon",
              modelID: "gemini-4-neon",
              providerID: "github-copilot",
              type: "chat",
              name: "Gemini 4 Neon",
              enabled: true,
              status: "active",
              time: { released: 200 },
              variants: [{ id: "low" }, { id: "high" }, { id: "xhigh" }],
              cost: [{ input: 3, output: 15 }],
            },
            {
              id: "deepseek-v4.1-flash",
              modelID: "deepseek-v4.1-flash",
              providerID: "opencode-go",
              type: "chat",
              name: "DeepSeek V4.1 Flash 1214",
              enabled: true,
              status: "active",
              time: { released: 300 },
              variants: [{ id: "low" }, { id: "high" }, { id: "max" }],
              cost: [{ input: 0.15, output: 0.6 }],
            },
            {
              id: "disabled-model",
              modelID: "disabled-model",
              providerID: "opencode-go",
              type: "chat",
              name: "Disabled",
              enabled: false,
              status: "active",
              time: { released: 100 },
              variants: [],
              cost: [],
            },
            {
              id: "image-model",
              modelID: "image-model",
              providerID: "opencode-go",
              type: "image",
              name: "Image Gen",
              enabled: true,
              status: "active",
              time: { released: 100 },
              variants: [],
              cost: [],
            },
          ],
        },
      },
    },
    ui: {
      toast: {
        show(toast: { title?: string; message: string; variant?: string }) {
          toasts.push(toast)
        },
      },
      dialog: {
        clear() {},
        async alert(input: { title: string; message: string }) {
          alerts.push(input)
        },
        async confirm() {
          return options?.confirmReply ?? true
        },
        async prompt() {
          return options?.promptReply
        },
        async select(input: RecordedSelect) {
          selects.push(input)
          const handler = script[step++]
          if (!handler) return undefined
          const result = handler(input)
          if (result && typeof result === "object" && "action" in result) {
            const action = input.actions?.find((item) => item.bind === result.action)
            assert.ok(action, `Missing action ${result.action}`)
            action.onTrigger(result.value)
            return undefined
          }
          return result
        },
      },
    },
  }

  return {
    context: context as never,
    getState: () => state,
    layers,
    toasts,
    alerts,
    selects,
  }
}

test("registers /allonsy and /roles slash command in TUI keymap layer", () => {
  const mock = createMockTuiContext([])
  setupTui(mock.context)

  assert.equal(mock.layers.length, 1)
  const layer = mock.layers[0]() as {
    mode: string
    commands: Array<{ id: string; palette: boolean; slash: { name: string; aliases: string[] } }>
  }
  assert.equal(layer.mode, "global")
  assert.equal(layer.commands[0].id, "allonsy.roles")
  assert.equal(layer.commands[0].palette, true)
  assert.deepEqual(layer.commands[0].slash, { name: "allonsy", aliases: ["roles"] })
})

test("interactive menu toggles models, sets variants, adds custom models, previews, and resets", async () => {
  const mock = createMockTuiContext(
    [
      // 1. Role overview -> pick Implementer
      (call) => {
        assert.match(call.title, /Allonsy/)
        assert.deepEqual(
          call.options.filter((o) => o.category === "Roles").map((o) => o.value),
          ["role:implementer", "role:reviewer", "role:problemSolver"],
        )
        return "role:implementer"
      },
      // 2. Implementer picker -> disabled & image models excluded; toggle concrete Neon (upgrades placeholder)
      (call) => {
        assert.ok(!call.options.some((o) => o.description?.includes("disabled-model")))
        assert.ok(!call.options.some((o) => o.description?.includes("image-model")))
        return "model:github-copilot/gemini-4-neon"
      },
      // 3. Set variant via ctrl+v on Neon
      () => ({ action: "ctrl+v", value: "model:github-copilot/gemini-4-neon" }),
      // 4. Variant sub-select -> pick "xhigh"
      (call) => {
        assert.match(call.title, /Variant for Gemini 4 Neon/)
        return "xhigh"
      },
      // 5. Add custom model
      () => "action:custom",
      // 6. Done with Implementer -> back to overview
      () => "action:done",
      // 7. Preview generated prompts
      () => "action:preview",
      // 8. Pick Reviewer and clear with ctrl+x
      () => "role:reviewer",
      () => ({ action: "ctrl+x" }),
      () => "action:done",
      // 9. Reset to defaults
      () => "action:reset",
      // 10. Close menu
      () => undefined,
    ],
    {
      promptReply: "anthropic/claude-sonnet-4-5#high",
      confirmReply: true,
    },
  )

  await openRoleMenu(mock.context)

  assert.equal(mock.alerts.length, 1)
  assert.match(mock.alerts[0].message, /Gemini 4 Neon #xhigh/)
  assert.match(mock.alerts[0].message, /anthropic\/claude-sonnet-4-5#high/)

  // After reset, state is back to baseline defaults
  assert.equal(mock.getState().custom, false)
  assert.deepEqual(mock.getState().roles, DEFAULT_ROLE_MODELS)
  assert.ok(mock.toasts.some((toast) => toast.message.includes("reset to defaults")))
})

test("shows error toast gracefully when server RPC is unavailable", async () => {
  const mock = createMockTuiContext([], { rpcError: new Error("plugin not loaded") })
  await openRoleMenu(mock.context)

  assert.equal(mock.selects.length, 0)
  assert.equal(mock.toasts.length, 1)
  assert.equal(mock.toasts[0].variant, "error")
  assert.match(mock.toasts[0].message, /plugin not loaded/)
})
