import { Plugin } from "@opencode/plugin"
import { DEFAULT_EXPANSION, DEFAULT_TRIGGER, expandMessages } from "./expand.ts"

export { DEFAULT_EXPANSION, DEFAULT_TRIGGER, expandMessages, expandText } from "./expand.ts"

export default Plugin.define({
  id: "allonsy",
  async setup(ctx) {
    const trigger =
      typeof ctx.options.trigger === "string" && ctx.options.trigger.length > 0
        ? ctx.options.trigger
        : DEFAULT_TRIGGER
    const expansion =
      typeof ctx.options.expansion === "string" ? ctx.options.expansion : DEFAULT_EXPANSION

    const registrations = await Promise.all([
      ctx.session.hook("context", (event) => {
        expandMessages(event.messages, trigger, expansion)
      }),
      ctx.session.hook("compaction", (event) => {
        expandMessages(event.messages, trigger, expansion)
      }),
      ctx.session.hook("generate", (event) => {
        expandMessages(event.messages, trigger, expansion)
      }),
    ])

    return async () => {
      await Promise.all(registrations.map((registration) => registration.dispose()))
    }
  },
})
