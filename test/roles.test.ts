import assert from "node:assert/strict"
import test from "node:test"
import {
  DEFAULT_ROLE_MODELS,
  buildDefaultTriggers,
  buildInvariants,
  formatRoleModel,
  formatRoleSummary,
  normalizeRoleModel,
  normalizeRoleModelList,
  normalizeRoleModels,
  setRoleModelVariant,
  splitModelVariant,
  toggleRoleModel,
  withModelVariant,
} from "../src/roles.ts"

test("normalizes single strings, arrays, objects, aliases, and empty lists", () => {
  assert.deepEqual(normalizeRoleModel("  github-copilot/gemini-4-neon  "), {
    id: "github-copilot/gemini-4-neon",
  })
  assert.deepEqual(
    normalizeRoleModel({ id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" }),
    { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
  )
  assert.deepEqual(normalizeRoleModel({ id: "Gemini 4 Neon", name: "Gemini 4 Neon" }), {
    id: "Gemini 4 Neon",
  })
  assert.equal(normalizeRoleModel("   "), undefined)

  assert.deepEqual(
    normalizeRoleModelList([
      "github-copilot/gemini-4-neon",
      { id: "GITHUB-COPILOT/GEMINI-4-NEON", name: "Duplicate" },
      { id: "deepseek/deepseek-flash", name: "DeepSeek V4.1 Flash 1214" },
    ]),
    [
      { id: "github-copilot/gemini-4-neon" },
      { id: "deepseek/deepseek-flash", name: "DeepSeek V4.1 Flash 1214" },
    ],
  )

  const normalized = normalizeRoleModels({
    implementer: "anthropic/claude-sonnet-4-5",
    reviewer: [],
    "problem-solver": [{ id: "openai/o3-pro", name: "o3 Pro" }],
  })
  assert.deepEqual(normalized, {
    implementer: [{ id: "anthropic/claude-sonnet-4-5" }],
    reviewer: [],
    problemSolver: [{ id: "openai/o3-pro", name: "o3 Pro" }],
  })

  const snakeAlias = normalizeRoleModels({
    problem_solver: "github-copilot/gemini-4-carbon",
  })
  assert.deepEqual(snakeAlias.problemSolver, [{ id: "github-copilot/gemini-4-carbon" }])
  assert.deepEqual(snakeAlias.implementer, DEFAULT_ROLE_MODELS.implementer)
})

test("formats concrete catalog models cleanly with backticked ids and variants", () => {
  assert.equal(
    formatRoleModel({ id: "github-copilot/gemini-4-neon#high", name: "Gemini 4 Neon" }),
    "Gemini 4 Neon `github-copilot/gemini-4-neon#high`",
  )
  assert.equal(formatRoleModel({ id: "Gemini 4 Neon" }), "Gemini 4 Neon")
  assert.equal(
    formatRoleSummary([
      { id: "github-copilot/gemini-4-neon#high", name: "Gemini 4 Neon" },
      { id: "deepseek/deepseek-flash", name: "DeepSeek V4.1 Flash 1214" },
    ]),
    "Gemini 4 Neon #high, DeepSeek V4.1 Flash 1214",
  )
  assert.equal(formatRoleSummary([]), "none")

  assert.deepEqual(splitModelVariant("a/b#xhigh"), { baseId: "a/b", variant: "xhigh" })
  assert.deepEqual(splitModelVariant("a/b"), { baseId: "a/b" })
  assert.equal(withModelVariant("a/b#low", "max"), "a/b#max")
  assert.equal(withModelVariant("a/b#low", undefined), "a/b")
})

test("builds dynamic invariants and triggers for 0, 1, and multiple models per role", () => {
  const multi = {
    implementer: [
      { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
      { id: "opencode-go/deepseek-v4.1-flash#high", name: "DeepSeek V4.1 Flash 1214" },
      { id: "anthropic/claude-sonnet-4-5", name: "Claude Sonnet 4.5" },
    ],
    reviewer: [{ id: "github-copilot/gemini-4-hydrogen", name: "Gemini 4 Hydrogen" }],
    problemSolver: [{ id: "github-copilot/gemini-4-carbon", name: "Gemini 4 Carbon" }],
  }
  const multiInvariants = buildInvariants(multi)
  assert.match(
    multiInvariants,
    /parallel implementation & mutual review \(Gemini 4 Neon `github-copilot\/gemini-4-neon`, DeepSeek V4\.1 Flash 1214 `opencode-go\/deepseek-v4\.1-flash#high`, and Claude Sonnet 4\.5 `anthropic\/claude-sonnet-4-5`\)/,
  )
  assert.match(
    multiInvariants,
    /adversarial review \(Gemini 4 Hydrogen `github-copilot\/gemini-4-hydrogen` primarily; Gemini 4 Carbon `github-copilot\/gemini-4-carbon` only in exceptional cases\)/,
  )

  const singleImplOnlyReviewer = {
    implementer: [{ id: "anthropic/claude-sonnet-4-5", name: "Claude Sonnet 4.5" }],
    reviewer: [{ id: "openai/gpt-5", name: "GPT-5" }],
    problemSolver: [],
  }
  assert.match(buildInvariants(singleImplOnlyReviewer), /swarming \(Claude Sonnet 4\.5 `anthropic\/claude-sonnet-4-5`\)/)
  assert.match(buildInvariants(singleImplOnlyReviewer), /adversarial review \(GPT-5 `openai\/gpt-5`\)/)
  assert.match(
    buildDefaultTriggers(singleImplOnlyReviewer)["allons-y!"],
    /Swarm implementation with Claude Sonnet 4\.5 `anthropic\/claude-sonnet-4-5`\. Use GPT-5 `openai\/gpt-5` as primary adversarial reviewer\./,
  )
  assert.match(
    buildDefaultTriggers(singleImplOnlyReviewer)["j'accuse!"],
    /^Review adversarially with GPT-5 `openai\/gpt-5`\./,
  )

  const onlyProblemSolver = {
    implementer: [],
    reviewer: [],
    problemSolver: [{ id: "github-copilot/gemini-4-carbon", name: "Gemini 4 Carbon" }],
  }
  assert.match(
    buildInvariants(onlyProblemSolver),
    /hardcore adversarial review \(Gemini 4 Carbon `github-copilot\/gemini-4-carbon` only in exceptional cases\)/,
  )
  assert.match(
    buildDefaultTriggers(onlyProblemSolver)["j'accuse!"],
    /escalate to Gemini 4 Carbon `github-copilot\/gemini-4-carbon` only in exceptional cases/,
  )

  const empty = { implementer: [], reviewer: [], problemSolver: [] }
  assert.match(buildInvariants(empty), /Reserve plans, swarming, and adversarial review for substantial/)
  assert.equal(
    buildDefaultTriggers(empty)["allons-y!"],
    "Swarm implementation. Review adversarially. Commit small and often. Push every milestone.",
  )
})

test("toggles models cleanly, upgrades name-only placeholders, and updates variants", () => {
  const upgraded = toggleRoleModel(
    [{ id: "Gemini 4 Neon" }, { id: "DeepSeek V4.1 Flash 1214" }],
    { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
  )
  assert.deepEqual(upgraded, [
    { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
    { id: "DeepSeek V4.1 Flash 1214" },
  ])

  const toggledOff = toggleRoleModel(upgraded, {
    id: "github-copilot/gemini-4-neon",
    name: "Gemini 4 Neon",
  })
  assert.deepEqual(toggledOff, [{ id: "DeepSeek V4.1 Flash 1214" }])

  const withVariant = setRoleModelVariant(
    upgraded,
    { id: "github-copilot/gemini-4-neon", name: "Gemini 4 Neon" },
    "xhigh",
  )
  assert.deepEqual(withVariant, [
    { id: "github-copilot/gemini-4-neon#xhigh", name: "Gemini 4 Neon" },
    { id: "DeepSeek V4.1 Flash 1214" },
  ])

  const removedWithVariant = toggleRoleModel(withVariant, {
    id: "github-copilot/gemini-4-neon",
    name: "Gemini 4 Neon",
  })
  assert.deepEqual(removedWithVariant, [{ id: "DeepSeek V4.1 Flash 1214" }])
})
