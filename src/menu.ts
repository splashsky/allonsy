import type { Context, DialogSelectOption } from "@opencode/plugin/tui/context"
import {
  ROLE_KEYS,
  ROLE_META,
  formatRoleSummary,
  normalizeRoleModel,
  setRoleModelVariant,
  splitModelVariant,
  toggleRoleModel,
  type RoleKey,
  type RoleModel,
  type RoleModels,
} from "./roles.ts"
import { AllonsyRpc, type AllonsyState } from "./rpc.ts"

interface CatalogModel {
  readonly fullId: string
  readonly id: string
  readonly providerID: string
  readonly providerName: string
  readonly name: string
  readonly released: number
  readonly status: string
  readonly variants: readonly string[]
  readonly costHint?: string
}

type PickerEntry =
  | { readonly kind: "done" }
  | { readonly kind: "custom" }
  | { readonly kind: "model"; readonly model: RoleModel; readonly catalog?: CatalogModel }

type PendingPickerAction =
  | { readonly kind: "done" }
  | { readonly kind: "clear" }
  | { readonly kind: "variant"; readonly model: RoleModel; readonly catalog?: CatalogModel }

function formatCostHint(
  cost: ReadonlyArray<{ readonly input: number; readonly output: number }> | undefined,
): string | undefined {
  if (!cost || cost.length === 0) return undefined
  const first = cost[0]
  if (typeof first.input !== "number" || typeof first.output !== "number") return undefined
  if (first.input === 0 && first.output === 0) return undefined
  const formatPrice = (value: number) =>
    value >= 1 ? `$${value.toFixed(2).replace(/\.00$/, "")}` : `$${value}`
  return `${formatPrice(first.input)}/${formatPrice(first.output)}`
}

function loadCatalog(
  context: Context,
  location: ReturnType<Context["data"]["location"]["default"]>,
): CatalogModel[] {
  const providers = context.data.location.provider.list(location) ?? []
  const providerNames = new Map<string, string>()
  for (const provider of providers) {
    providerNames.set(provider.id, provider.name || provider.id)
  }

  const models = context.data.location.model.list(location) ?? []
  const result: CatalogModel[] = []

  for (const model of models) {
    if (!model.enabled) continue
    if (model.type && model.type !== "chat") continue
    const fullId = `${model.providerID}/${model.id}`
    const variants = Array.isArray(model.variants)
      ? model.variants
          .map((variant) => (typeof variant === "string" ? variant : variant?.id))
          .filter((id): id is string => typeof id === "string" && id.length > 0)
      : []

    result.push({
      fullId,
      id: model.id,
      providerID: model.providerID,
      providerName: providerNames.get(model.providerID) ?? model.providerID,
      name: model.name || model.id,
      released: model.time?.released ?? 0,
      status: model.status ?? "active",
      variants,
      costHint: formatCostHint(model.cost),
    })
  }

  result.sort((left, right) => {
    const providerDiff = left.providerName.localeCompare(right.providerName)
    if (providerDiff !== 0) return providerDiff
    const releaseDiff = right.released - left.released
    if (releaseDiff !== 0) return releaseDiff
    return left.name.localeCompare(right.name)
  })

  return result
}

function formatPreviewMessage(state: AllonsyState): string {
  const lines = [
    "Core roles:",
    `• Implementer: ${formatRoleSummary(state.roles.implementer)}`,
    `• Reviewer: ${formatRoleSummary(state.roles.reviewer)}`,
    `• Problem-Solver: ${formatRoleSummary(state.roles.problemSolver)}`,
    "",
    "Tier 1 invariants:",
    state.invariantsEnabled ? state.invariants : "(disabled)",
    "",
    "allons-y!:",
    state.triggers["allons-y!"] ?? "(unset)",
    "",
    "j'accuse!:",
    state.triggers["j'accuse!"] ?? "(unset)",
  ]
  return lines.join("\n")
}

async function pickVariant(
  context: Context,
  model: RoleModel,
  catalog?: CatalogModel,
): Promise<{ readonly cancelled: boolean; readonly variant?: string }> {
  const { baseId, variant: currentVariant } = splitModelVariant(model.id)
  const label = model.name ?? baseId

  if (catalog && catalog.variants.length > 0) {
    const options: DialogSelectOption<string>[] = [
      {
        title: "Default (no variant)",
        value: "",
        description: baseId,
        footer: currentVariant ? undefined : "current",
      },
      ...catalog.variants.map((variant) => ({
        title: `#${variant}`,
        value: variant,
        description: `${baseId}#${variant}`,
        footer: currentVariant === variant ? "current" : undefined,
      })),
    ]

    const chosen = await context.ui.dialog.select<string>({
      title: `Variant for ${label}`,
      current: currentVariant ?? "",
      options,
    })

    if (chosen === undefined) return { cancelled: true }
    return { cancelled: false, variant: chosen || undefined }
  }

  const entered = await context.ui.dialog.prompt({
    title: `Variant for ${label}`,
    description: "Leave empty to use the model's default reasoning/effort level.",
    placeholder: "e.g. low, medium, high, max",
    value: currentVariant ?? "",
  })

  if (entered === undefined) return { cancelled: true }
  const trimmed = entered.trim().replace(/^#/, "")
  return { cancelled: false, variant: trimmed || undefined }
}

async function editRoleModels(
  context: Context,
  role: RoleKey,
  initialState: AllonsyState,
  catalog: readonly CatalogModel[],
  saveRoles: (roles: RoleModels) => Promise<AllonsyState>,
): Promise<AllonsyState> {
  const meta = ROLE_META[role]
  const catalogByBaseId = new Map<string, CatalogModel>()
  for (const item of catalog) {
    catalogByBaseId.set(item.fullId.toLowerCase(), item)
  }

  let state = initialState
  let currentKey: string | undefined

  while (true) {
    const selectedModels = state.roles[role]
    const selectedBaseIds = new Set(
      selectedModels.map((model) => splitModelVariant(model.id).baseId.toLowerCase()),
    )

    const entries = new Map<string, PickerEntry>()
    const options: DialogSelectOption<string>[] = []

    for (const model of selectedModels) {
      const { baseId, variant } = splitModelVariant(model.id)
      const matchedCatalog = catalogByBaseId.get(baseId.toLowerCase())
      const key = `model:${model.id.toLowerCase()}`
      entries.set(key, { kind: "model", model, catalog: matchedCatalog })

      options.push({
        title: `[x] ${model.name ?? model.id}`,
        value: key,
        description: model.id,
        footer: variant ? `#${variant}` : "selected",
        category: "Selected",
      })
    }

    entries.set("action:done", { kind: "done" })
    options.push({
      title: "Done — Back to roles",
      value: "action:done",
      description: `Keep ${selectedModels.length} ${selectedModels.length === 1 ? "model" : "models"} for ${meta.label}`,
      category: "Actions",
    })

    entries.set("action:custom", { kind: "custom" })
    options.push({
      title: "+ Add custom model...",
      value: "action:custom",
      description: "Enter providerID/modelID, providerID/modelID#variant, or a model name",
      category: "Actions",
    })

    for (const item of catalog) {
      if (selectedBaseIds.has(item.fullId.toLowerCase())) continue
      const key = `model:${item.fullId.toLowerCase()}`
      const candidate: RoleModel = { id: item.fullId, name: item.name }
      entries.set(key, { kind: "model", model: candidate, catalog: item })

      const footerParts: string[] = []
      if (item.costHint) footerParts.push(item.costHint)
      if (item.status && item.status !== "active") footerParts.push(item.status)

      options.push({
        title: `[ ] ${item.name}`,
        value: key,
        description: item.fullId,
        footer: footerParts.length > 0 ? footerParts.join(" · ") : undefined,
        category: item.providerName,
      })
    }

    let pendingAction: PendingPickerAction | undefined

    const selectedKey = await context.ui.dialog.select<string>({
      title: `${meta.label} Models (${selectedModels.length} selected)`,
      placeholder: "Search models... (Enter to toggle, Esc for roles)",
      current: currentKey && entries.has(currentKey) ? currentKey : undefined,
      options,
      actions: [
        {
          bind: "ctrl+v",
          title: "Variant",
          onTrigger: (value) => {
            const entry = entries.get(value)
            if (!entry || entry.kind !== "model") {
              context.ui.toast.show({
                title: "Allonsy",
                message: "Highlight a model to set its variant.",
                variant: "info",
              })
              return
            }
            currentKey = value
            pendingAction = { kind: "variant", model: entry.model, catalog: entry.catalog }
            context.ui.dialog.clear()
          },
        },
        {
          bind: "ctrl+x",
          title: "Clear",
          selection: "none",
          onTrigger: () => {
            pendingAction = { kind: "clear" }
            context.ui.dialog.clear()
          },
        },
        {
          bind: "ctrl+s",
          title: "Done",
          side: "right",
          selection: "none",
          onTrigger: () => {
            pendingAction = { kind: "done" }
            context.ui.dialog.clear()
          },
        },
      ],
    })

    if (pendingAction) {
      const action: PendingPickerAction = pendingAction
      if (action.kind === "done") return state
      if (action.kind === "clear") {
        state = await saveRoles({ ...state.roles, [role]: [] })
        currentKey = undefined
        context.ui.toast.show({
          title: "Allonsy",
          message: `Cleared ${meta.label} models.`,
          variant: "info",
        })
        continue
      }
      if (action.kind === "variant") {
        const result = await pickVariant(context, action.model, action.catalog)
        if (!result.cancelled) {
          const updatedList = setRoleModelVariant(state.roles[role], action.model, result.variant)
          state = await saveRoles({ ...state.roles, [role]: updatedList })
          context.ui.toast.show({
            title: "Allonsy",
            message: `${meta.label}: ${action.model.name ?? action.model.id}${result.variant ? ` #${result.variant}` : " (default)"}`,
            variant: "success",
          })
        }
        continue
      }
    }

    if (selectedKey === undefined) return state

    const entry = entries.get(selectedKey)
    if (!entry || entry.kind === "done") return state

    if (entry.kind === "custom") {
      const raw = await context.ui.dialog.prompt({
        title: `Add custom ${meta.label} model`,
        description: "Accepts providerID/modelID, providerID/modelID#variant, or a model name.",
        placeholder: "e.g. github-copilot/gemini-4-neon#high",
      })
      if (raw !== undefined) {
        const { baseId } = splitModelVariant(raw.trim())
        const matched = catalogByBaseId.get(baseId.toLowerCase())
        const normalized = normalizeRoleModel(
          matched ? { id: raw.trim(), name: matched.name } : raw.trim(),
        )
        if (normalized) {
          const alreadyPresent = state.roles[role].some(
            (existing) => existing.id.toLowerCase() === normalized.id.toLowerCase(),
          )
          if (!alreadyPresent) {
            state = await saveRoles({
              ...state.roles,
              [role]: [...state.roles[role], normalized],
            })
            currentKey = `model:${normalized.id.toLowerCase()}`
            context.ui.toast.show({
              title: "Allonsy",
              message: `Added ${normalized.name ?? normalized.id} to ${meta.label}.`,
              variant: "success",
            })
          }
        }
      }
      continue
    }

    currentKey = selectedKey
    const nextList = toggleRoleModel(state.roles[role], entry.model)
    state = await saveRoles({ ...state.roles, [role]: nextList })
  }
}

export async function openRoleMenu(context: Context): Promise<void> {
  const location = context.location ?? context.data.location.default()
  const api = context.client.rpc(AllonsyRpc)

  let state: AllonsyState
  try {
    const [fetchedState] = await Promise.all([
      api.getState({}, { location }),
      context.data.location.model.sync(location).catch(() => undefined),
      context.data.location.provider.sync(location).catch(() => undefined),
    ])
    state = fetchedState as AllonsyState
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    context.ui.toast.show({
      title: "Allonsy unavailable",
      message: `Could not reach the Allonsy server plugin: ${detail}`,
      variant: "error",
    })
    return
  }

  const saveRoles = async (roles: RoleModels): Promise<AllonsyState> => {
    const saved = await api.setRoles({ roles }, { location })
    return saved as AllonsyState
  }

  let currentChoice: string | undefined

  while (true) {
    const options: DialogSelectOption<string>[] = [
      ...ROLE_KEYS.map((key) => {
        const meta = ROLE_META[key]
        const assigned = state.roles[key]
        return {
          title: `${meta.label} (${assigned.length})`,
          value: `role:${key}`,
          description: meta.summary,
          footer: formatRoleSummary(assigned),
          category: "Roles",
        }
      }),
      {
        title: "Preview generated prompts",
        value: "action:preview",
        description: "Inspect active Tier 1 invariants and Tier 2 trigger expansions",
        category: "Actions",
      },
      {
        title: "Reset to defaults",
        value: "action:reset",
        description: "Restore baseline Implementer, Reviewer, and Problem-Solver models",
        footer: state.custom ? "custom" : "defaults",
        category: "Actions",
      },
    ]

    const choice = await context.ui.dialog.select<string>({
      title: "Allonsy — Core Role Models",
      placeholder: "Select a role to add or remove models...",
      current: currentChoice,
      options,
    })

    if (!choice) return
    currentChoice = choice

    if (choice === "action:preview") {
      await context.ui.dialog.alert({
        title: "Allonsy — Active Prompts",
        message: formatPreviewMessage(state),
      })
      continue
    }

    if (choice === "action:reset") {
      const confirmed = await context.ui.dialog.confirm({
        title: "Reset role models?",
        message: "Restore Implementer, Reviewer, and Problem-Solver to their baseline defaults?",
        label: { confirm: "Reset", cancel: "Cancel" },
      })
      if (confirmed) {
        state = (await api.resetRoles({}, { location })) as AllonsyState
        context.ui.toast.show({
          title: "Allonsy",
          message: "Role models reset to defaults.",
          variant: "success",
        })
      }
      continue
    }

    if (choice.startsWith("role:")) {
      const role = choice.slice("role:".length) as RoleKey
      const catalog = loadCatalog(context, location)
      state = await editRoleModels(context, role, state, catalog, saveRoles)
    }
  }
}

export function setupTui(context: Context): void {
  context.keymap.layer(() => ({
    mode: "global",
    commands: [
      {
        id: "allonsy.roles",
        title: "Allonsy: Configure role models",
        description: "Assign one or more models to Implementer, Reviewer, and Problem-Solver roles",
        group: "Allonsy",
        palette: true,
        suggested: true,
        slash: { name: "allonsy", aliases: ["roles"] },
        run: () => openRoleMenu(context),
      },
    ],
  }))
}
