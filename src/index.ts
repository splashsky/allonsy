import { Plugin } from "@opencode/plugin"
import { DEFAULT_INVARIANTS, createExpander, resolveTriggers } from "./expand.ts"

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

function parseTriggersOption(options: Record<string, unknown>): Record<string, string> | undefined {
  const raw = options.triggers
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined

  const overrides: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") overrides[key] = value
  }
  return overrides
}

function parseInvariantsOption(options: Record<string, unknown>): string | undefined {
  const raw = options.invariants
  if (raw === false) return undefined
  if (typeof raw === "string") return raw.trim().length > 0 ? raw : undefined
  return DEFAULT_INVARIANTS
}

export default Plugin.define({
  id: "allonsy",
  async setup(ctx) {
    const overrides = parseTriggersOption(ctx.options) ?? {}

    if (typeof ctx.options.trigger === "string" && ctx.options.trigger.length > 0) {
      overrides[ctx.options.trigger] =
        typeof ctx.options.expansion === "string" ? ctx.options.expansion : ""
    }

    const invariants = parseInvariantsOption(ctx.options)
    const expander = createExpander(resolveTriggers(overrides))

    const registrations = await Promise.all([
      ctx.session.hook("context", (event) => {
        if (invariants) {
          event.system.push({ type: "text", text: invariants })
        }
        expander.expandMessages(event.messages)
      }),
      ctx.session.hook("compaction", (event) => {
        expander.expandMessages(event.messages)
      }),
      ctx.session.hook("generate", (event) => {
        expander.expandMessages(event.messages)
      }),
    ])

    return async () => {
      await Promise.all(registrations.map((registration) => registration.dispose()))
    }
  },
})
