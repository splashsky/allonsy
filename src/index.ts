import { Plugin } from "@opencode/plugin"
import {
  createExpander,
  resolveTriggers,
  type Expander,
} from "./expand.ts"
import {
  DEFAULT_ROLE_MODELS,
  buildDefaultTriggers,
  buildInvariants,
  cloneRoleModels,
  normalizeRoleModels,
  roleModelsEqual,
  type RoleModel,
  type RoleModels,
} from "./roles.ts"
import { AllonsyRpc, type AllonsyState } from "./rpc.ts"

export {
  ALL_DEFAULT_TRIGGERS,
  DEFAULT_ALL_TRIGGER,
  DEFAULT_EXPANSION,
  DEFAULT_INVARIANTS,
  DEFAULT_TRIGGER,
  DEFAULT_TRIGGERS,
  createExpander,
  expandMessages,
  expandText,
  resolveTriggers,
} from "./expand.ts"

export {
  DEFAULT_ROLE_MODELS,
  ROLE_KEYS,
  ROLE_META,
  buildDefaultTriggers,
  buildInvariants,
  formatRoleModel,
  formatRoleModelLabel,
  formatRoleModelList,
  formatRoleSummary,
  normalizeRoleModel,
  normalizeRoleModelList,
  normalizeRoleModels,
  roleModelsEqual,
  setRoleModelVariant,
  splitModelVariant,
  toggleRoleModel,
  withModelVariant,
  type RoleKey,
  type RoleMeta,
  type RoleModel,
  type RoleModels,
} from "./roles.ts"

export { AllonsyRpc, type AllonsyState } from "./rpc.ts"

export const ROLES_STORAGE_KEY = "roles"

type InvariantsOption =
  | { readonly mode: "dynamic" }
  | { readonly mode: "disabled" }
  | { readonly mode: "custom"; readonly text: string }

interface RuntimeSnapshot {
  readonly roles: RoleModels
  readonly custom: boolean
  readonly invariantsEnabled: boolean
  readonly invariants: string
  readonly triggers: Record<string, string>
  readonly expander: Expander
}

function parseTriggersOption(options: Record<string, unknown>): Record<string, string> | undefined {
  const raw = options.triggers
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined

  const overrides: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") overrides[key] = value
  }
  return overrides
}

function parseInvariantsOption(options: Record<string, unknown>): InvariantsOption {
  const raw = options.invariants
  if (raw === false) return { mode: "disabled" }
  if (typeof raw === "string") {
    return raw.trim().length > 0 ? { mode: "custom", text: raw } : { mode: "disabled" }
  }
  return { mode: "dynamic" }
}

function serializeRoleModel(model: RoleModel): Record<string, string> {
  return model.name ? { id: model.id, name: model.name } : { id: model.id }
}

function serializeRoleModels(roles: RoleModels): Record<string, Array<Record<string, string>>> {
  return {
    implementer: roles.implementer.map(serializeRoleModel),
    reviewer: roles.reviewer.map(serializeRoleModel),
    problemSolver: roles.problemSolver.map(serializeRoleModel),
  }
}

export default Plugin.define({
  id: "allonsy",
  async setup(ctx) {
    const overrides = parseTriggersOption(ctx.options) ?? {}

    if (typeof ctx.options.trigger === "string" && ctx.options.trigger.length > 0) {
      overrides[ctx.options.trigger] =
        typeof ctx.options.expansion === "string" ? ctx.options.expansion : ""
    }

    const invariantsOption = parseInvariantsOption(ctx.options)
    const baselineRoles = normalizeRoleModels(ctx.options.roles, DEFAULT_ROLE_MODELS)

    const buildSnapshot = (roles: RoleModels, custom: boolean): RuntimeSnapshot => {
      const normalized = cloneRoleModels(roles)
      const triggers = resolveTriggers(overrides, undefined, buildDefaultTriggers(normalized))
      const invariantsEnabled = invariantsOption.mode !== "disabled"
      const invariants =
        invariantsOption.mode === "disabled"
          ? ""
          : invariantsOption.mode === "custom"
            ? invariantsOption.text
            : buildInvariants(normalized)

      return {
        roles: normalized,
        custom,
        invariantsEnabled,
        invariants,
        triggers,
        expander: createExpander(triggers),
      }
    }

    const toState = (snapshot: RuntimeSnapshot): AllonsyState => ({
      roles: cloneRoleModels(snapshot.roles),
      custom: snapshot.custom,
      invariantsEnabled: snapshot.invariantsEnabled,
      invariants: snapshot.invariants,
      triggers: { ...snapshot.triggers },
    })

    let snapshot = buildSnapshot(baselineRoles, false)

    const syncFromStorage = async (): Promise<RuntimeSnapshot> => {
      if (!ctx.storage) return snapshot
      const stored = await ctx.storage.get(ROLES_STORAGE_KEY)
      const custom = stored !== undefined && stored !== null && typeof stored === "object" && !Array.isArray(stored)
      const nextRoles = custom
        ? normalizeRoleModels(stored, baselineRoles)
        : baselineRoles

      if (!roleModelsEqual(nextRoles, snapshot.roles) || custom !== snapshot.custom) {
        snapshot = buildSnapshot(nextRoles, custom)
      }
      return snapshot
    }

    await syncFromStorage()

    const disposables: Array<{ dispose(): Promise<void> }> = []

    if (ctx.rpc) {
      const rpcRegistration = await ctx.rpc.register(AllonsyRpc, {
        getState: async () => {
          const current = await syncFromStorage()
          return toState(current)
        },
        setRoles: async (input) => {
          const payload = input as { roles?: unknown }
          const nextRoles = normalizeRoleModels(payload.roles, {
            implementer: [],
            reviewer: [],
            problemSolver: [],
          })
          const serialized = serializeRoleModels(nextRoles)
          await ctx.storage?.set(ROLES_STORAGE_KEY, serialized)
          snapshot = buildSnapshot(nextRoles, true)
          await rpcRegistration.events.emit("updated", {
            roles: serialized,
            custom: true,
          })
          return toState(snapshot)
        },
        resetRoles: async () => {
          await ctx.storage?.remove(ROLES_STORAGE_KEY)
          snapshot = buildSnapshot(baselineRoles, false)
          await rpcRegistration.events.emit("updated", {
            roles: serializeRoleModels(snapshot.roles),
            custom: false,
          })
          return toState(snapshot)
        },
      })
      disposables.push(rpcRegistration)
    }

    const hookRegistrations = await Promise.all([
      ctx.session.hook("context", async (event) => {
        const current = await syncFromStorage()
        if (current.invariantsEnabled && current.invariants.length > 0) {
          event.system.push({ type: "text", text: current.invariants })
        }
        current.expander.expandMessages(event.messages)
      }),
      ctx.session.hook("compaction", async (event) => {
        const current = await syncFromStorage()
        current.expander.expandMessages(event.messages)
      }),
      ctx.session.hook("generate", async (event) => {
        const current = await syncFromStorage()
        current.expander.expandMessages(event.messages)
      }),
    ])
    disposables.push(...hookRegistrations)

    return async () => {
      await Promise.all(disposables.map((registration) => registration.dispose()))
    }
  },
})
