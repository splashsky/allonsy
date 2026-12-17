export type RoleKey = "implementer" | "reviewer" | "problemSolver"

export interface RoleModel {
  readonly id: string
  readonly name?: string
}

export interface RoleModels {
  readonly implementer: readonly RoleModel[]
  readonly reviewer: readonly RoleModel[]
  readonly problemSolver: readonly RoleModel[]
}

export interface RoleMeta {
  readonly key: RoleKey
  readonly label: string
  readonly summary: string
  readonly description: string
}

export const ROLE_KEYS: readonly RoleKey[] = ["implementer", "reviewer", "problemSolver"]

export const ROLE_META: Readonly<Record<RoleKey, RoleMeta>> = {
  implementer: {
    key: "implementer",
    label: "Implementer",
    summary: "Primary implementers (peer-review each other when multiple)",
    description: "Models used for implementation, swarming, and mutual code review.",
  },
  reviewer: {
    key: "reviewer",
    label: "Reviewer",
    summary: "Primary adversarial reviewer & rubber-duck",
    description: "Models used as the primary adversarial reviewer and sanity check.",
  },
  problemSolver: {
    key: "problemSolver",
    label: "Problem-Solver",
    summary: "Hardcore adversarial reviewer (exceptional cases)",
    description: "Heavyweight models reserved for exceptional cases and deep escalations.",
  },
}

export const DEFAULT_ROLE_MODELS: RoleModels = {
  implementer: [{ id: "Gemini 4 Neon" }, { id: "DeepSeek V4.1 Flash 1214" }],
  reviewer: [{ id: "Gemini 4 Hydrogen" }],
  problemSolver: [{ id: "Gemini 4 Carbon" }],
}

export function splitModelVariant(id: string): { baseId: string; variant?: string } {
  const hashIndex = id.lastIndexOf("#")
  if (hashIndex <= 0 || hashIndex === id.length - 1) {
    return { baseId: id }
  }
  return {
    baseId: id.slice(0, hashIndex),
    variant: id.slice(hashIndex + 1),
  }
}

export function withModelVariant(id: string, variant?: string): string {
  const { baseId } = splitModelVariant(id)
  const trimmed = variant?.trim()
  return trimmed ? `${baseId}#${trimmed}` : baseId
}

export function normalizeRoleModel(input: unknown): RoleModel | undefined {
  if (typeof input === "string") {
    const id = input.trim()
    return id.length > 0 ? { id } : undefined
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined
  }
  const record = input as Record<string, unknown>
  if (typeof record.id !== "string") return undefined
  const id = record.id.trim()
  if (id.length === 0) return undefined

  const rawName = typeof record.name === "string" ? record.name.trim() : ""
  if (rawName.length > 0 && rawName !== id) {
    return { id, name: rawName }
  }
  return { id }
}

export function normalizeRoleModelList(input: unknown): RoleModel[] {
  const items = Array.isArray(input) ? input : input === undefined || input === null ? [] : [input]
  const seen = new Set<string>()
  const result: RoleModel[] = []

  for (const item of items) {
    const model = normalizeRoleModel(item)
    if (!model) continue
    const key = model.id.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(model)
  }

  return result
}

function readRoleField(record: Record<string, unknown>, key: RoleKey): unknown {
  if (key in record) return record[key]
  if (key === "problemSolver") {
    if ("problem_solver" in record) return record.problem_solver
    if ("problem-solver" in record) return record["problem-solver"]
  }
  return undefined
}

function hasRoleField(record: Record<string, unknown>, key: RoleKey): boolean {
  if (key in record) return true
  if (key === "problemSolver") {
    return "problem_solver" in record || "problem-solver" in record
  }
  return false
}

export function normalizeRoleModels(
  input: unknown,
  fallback: RoleModels = DEFAULT_ROLE_MODELS,
): RoleModels {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return cloneRoleModels(fallback)
  }
  const record = input as Record<string, unknown>

  return {
    implementer: hasRoleField(record, "implementer")
      ? normalizeRoleModelList(readRoleField(record, "implementer"))
      : cloneRoleModelList(fallback.implementer),
    reviewer: hasRoleField(record, "reviewer")
      ? normalizeRoleModelList(readRoleField(record, "reviewer"))
      : cloneRoleModelList(fallback.reviewer),
    problemSolver: hasRoleField(record, "problemSolver")
      ? normalizeRoleModelList(readRoleField(record, "problemSolver"))
      : cloneRoleModelList(fallback.problemSolver),
  }
}

export function cloneRoleModelList(models: readonly RoleModel[]): RoleModel[] {
  return models.map((model) => (model.name ? { id: model.id, name: model.name } : { id: model.id }))
}

export function cloneRoleModels(roles: RoleModels): RoleModels {
  return {
    implementer: cloneRoleModelList(roles.implementer),
    reviewer: cloneRoleModelList(roles.reviewer),
    problemSolver: cloneRoleModelList(roles.problemSolver),
  }
}

export function roleModelsEqual(left: RoleModels, right: RoleModels): boolean {
  for (const key of ROLE_KEYS) {
    const a = left[key]
    const b = right[key]
    if (a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (a[i].id !== b[i].id || a[i].name !== b[i].name) return false
    }
  }
  return true
}

export function formatRoleModel(model: RoleModel): string {
  if (model.name && model.name !== model.id) {
    return `${model.name} \`${model.id}\``
  }
  return model.id
}

export function formatRoleModelList(models: readonly RoleModel[]): string | undefined {
  const formatted = models.map(formatRoleModel)
  if (formatted.length === 0) return undefined
  if (formatted.length === 1) return formatted[0]
  if (formatted.length === 2) return `${formatted[0]} and ${formatted[1]}`
  return `${formatted.slice(0, -1).join(", ")}, and ${formatted[formatted.length - 1]}`
}

export function formatRoleModelLabel(model: RoleModel): string {
  const { variant } = splitModelVariant(model.id)
  if (model.name) {
    return variant ? `${model.name} #${variant}` : model.name
  }
  return model.id
}

export function formatRoleSummary(models: readonly RoleModel[]): string {
  if (models.length === 0) return "none"
  return models.map(formatRoleModelLabel).join(", ")
}

export function buildInvariants(roles: RoleModels = DEFAULT_ROLE_MODELS): string {
  const implementers = formatRoleModelList(roles.implementer)
  const reviewers = formatRoleModelList(roles.reviewer)
  const problemSolvers = formatRoleModelList(roles.problemSolver)

  const implClause = implementers
    ? roles.implementer.length > 1
      ? `parallel implementation & mutual review (${implementers})`
      : `swarming (${implementers})`
    : "swarming"

  let reviewClause: string
  if (reviewers && problemSolvers) {
    reviewClause = `adversarial review (${reviewers} primarily; ${problemSolvers} only in exceptional cases)`
  } else if (reviewers) {
    reviewClause = `adversarial review (${reviewers})`
  } else if (problemSolvers) {
    reviewClause = `hardcore adversarial review (${problemSolvers} only in exceptional cases)`
  } else {
    reviewClause = "adversarial review"
  }

  return [
    "# Invariants",
    "",
    `- **Proportionality**: handle questions and small edits directly—no planning preambles, extra turns, or subagents. Reserve plans, ${implClause}, and ${reviewClause} for substantial, risky, or clearly parallel work; never delegate recursively from subagents.`,
    "- **Minimal & uncapped**: simplest clean design, tight diffs, delete dead code; no artificial limits or caps.",
    "- **Verify & finish**: watch edge cases, perf, and correctness as you write; prove changes with real targeted tests/runs and fix failures before stopping.",
  ].join("\n")
}

export function buildDefaultTriggers(roles: RoleModels = DEFAULT_ROLE_MODELS): Record<string, string> {
  const implementers = formatRoleModelList(roles.implementer)
  const reviewers = formatRoleModelList(roles.reviewer)
  const problemSolvers = formatRoleModelList(roles.problemSolver)

  const implSentence = implementers
    ? roles.implementer.length > 1
      ? `Swarm implementation and cross-review each other with ${implementers}.`
      : `Swarm implementation with ${implementers}.`
    : "Swarm implementation."

  let allonsyReviewSentence: string
  let jaccuseLead: string

  if (reviewers && problemSolvers) {
    allonsyReviewSentence = `Use ${reviewers} as primary adversarial reviewer (${problemSolvers} only in exceptional cases).`
    jaccuseLead = `Review adversarially with ${reviewers} as primary reviewer (${problemSolvers} only in exceptional cases).`
  } else if (reviewers) {
    allonsyReviewSentence = `Use ${reviewers} as primary adversarial reviewer.`
    jaccuseLead = `Review adversarially with ${reviewers}.`
  } else if (problemSolvers) {
    allonsyReviewSentence = `Escalate hardcore adversarial review to ${problemSolvers} only in exceptional cases.`
    jaccuseLead = `Review adversarially (escalate to ${problemSolvers} only in exceptional cases).`
  } else {
    allonsyReviewSentence = "Review adversarially."
    jaccuseLead = "Review adversarially."
  }

  return {
    "allons-y!": `${implSentence} ${allonsyReviewSentence} Commit small and often. Push every milestone.`,
    "nonpareil!": "No artificial limits or caps. Audit performance and correctness.",
    "veritas!": "Prove every change with real tests and execution. Verify edge cases; never assume.",
    "laconic!": "Keep it minimal. Simplest clean design, tight diff, remove dead code, no bloat.",
    "maquette!": "Design before editing. Outline the plan, tradeoffs, and invariants first.",
    "bravura!":
      "Finish end-to-end without stopping early. Resolve every failure and cleanup item until everything passes.",
    "j'accuse!": `${jaccuseLead} Try to break it—hunt for bugs, race conditions, security flaws, and weak assumptions.`,
  }
}

export function toggleRoleModel(
  models: readonly RoleModel[],
  candidate: RoleModel,
): RoleModel[] {
  const { baseId: candidateBase } = splitModelVariant(candidate.id)
  const candidateIdLower = candidate.id.toLowerCase()
  const candidateBaseLower = candidateBase.toLowerCase()
  const candidateNameLower = candidate.name?.toLowerCase()

  const exactIndex = models.findIndex((item) => {
    const itemIdLower = item.id.toLowerCase()
    const itemBaseLower = splitModelVariant(item.id).baseId.toLowerCase()
    return itemIdLower === candidateIdLower || itemBaseLower === candidateBaseLower
  })

  if (exactIndex >= 0) {
    return models.filter((_, index) => index !== exactIndex)
  }

  // If an existing entry is a name-only placeholder (no provider prefix) matching
  // the catalog model's display name, replace it with the concrete model reference.
  if (candidateNameLower && candidate.id.includes("/")) {
    const placeholderIndex = models.findIndex(
      (item) => !item.id.includes("/") && item.id.toLowerCase() === candidateNameLower,
    )
    if (placeholderIndex >= 0) {
      return models.map((item, index) => (index === placeholderIndex ? candidate : item))
    }
  }

  return [...models, candidate]
}

export function setRoleModelVariant(
  models: readonly RoleModel[],
  candidate: RoleModel,
  variant?: string,
): RoleModel[] {
  const updated: RoleModel = {
    id: withModelVariant(candidate.id, variant),
    ...(candidate.name ? { name: candidate.name } : {}),
  }
  const targetBaseLower = splitModelVariant(updated.id).baseId.toLowerCase()

  const existingIndex = models.findIndex(
    (item) => splitModelVariant(item.id).baseId.toLowerCase() === targetBaseLower,
  )

  if (existingIndex >= 0) {
    return models.map((item, index) => (index === existingIndex ? updated : item))
  }

  const candidateNameLower = candidate.name?.toLowerCase()
  if (candidateNameLower && updated.id.includes("/")) {
    const placeholderIndex = models.findIndex(
      (item) => !item.id.includes("/") && item.id.toLowerCase() === candidateNameLower,
    )
    if (placeholderIndex >= 0) {
      return models.map((item, index) => (index === placeholderIndex ? updated : item))
    }
  }

  return [...models, updated]
}
