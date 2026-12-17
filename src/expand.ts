import {
  DEFAULT_ROLE_MODELS,
  buildDefaultTriggers,
  buildInvariants,
} from "./roles.ts"

export const DEFAULT_INVARIANTS = buildInvariants(DEFAULT_ROLE_MODELS)

export const DEFAULT_TRIGGERS: Readonly<Record<string, string>> =
  buildDefaultTriggers(DEFAULT_ROLE_MODELS)

export const DEFAULT_ALL_TRIGGER = "carte blanche!"

export const DEFAULT_TRIGGER = "allons-y!"
export const DEFAULT_EXPANSION = DEFAULT_TRIGGERS["allons-y!"]

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function resolveTriggers(
  overrides?: Readonly<Record<string, string>>,
  allTrigger: string = DEFAULT_ALL_TRIGGER,
  baseTriggers: Readonly<Record<string, string>> = DEFAULT_TRIGGERS,
): Record<string, string> {
  const allKey = allTrigger.toLowerCase()
  const merged: Record<string, string> = { ...baseTriggers }

  if (overrides) {
    for (const [key, value] of Object.entries(overrides)) {
      if (!key) continue
      merged[key] = value
    }
  }

  const combined = Object.entries(merged)
    .filter(([key, value]) => key.toLowerCase() !== allKey && value.length > 0)
    .map(([, value]) => value)
    .join(" ")

  if (allTrigger) {
    const alreadySet = Object.keys(merged).some((key) => key.toLowerCase() === allKey)
    if (!alreadySet && combined.length > 0) {
      merged[allTrigger] = combined
    }
  }

  return merged
}

export const ALL_DEFAULT_TRIGGERS: Readonly<Record<string, string>> = resolveTriggers()

interface TextPartLike {
  readonly type: "text"
  readonly text: string
}

interface NonTextPartLike {
  readonly type: string
}

type PartLike = TextPartLike | NonTextPartLike

export interface MessageLike {
  readonly role: string
  readonly content: ReadonlyArray<PartLike>
}

function isTextPart(part: PartLike): part is TextPartLike {
  return part.type === "text" && "text" in part && typeof part.text === "string"
}

export interface Expander {
  expandText(text: string): string
  expandMessages<T extends MessageLike>(messages: T[]): boolean
}

export function createExpander(triggers: Readonly<Record<string, string>> = ALL_DEFAULT_TRIGGERS): Expander {
  const lookup = new Map<string, string>()
  const keys: string[] = []

  for (const [trigger, expansion] of Object.entries(triggers)) {
    if (!trigger) continue
    const normalized = trigger.toLowerCase()
    if (!lookup.has(normalized)) keys.push(trigger)
    lookup.set(normalized, expansion)
  }

  keys.sort((a, b) => b.length - a.length)

  const matcher = keys.length > 0 ? new RegExp(keys.map(escapeRegExp).join("|"), "gi") : undefined

  const expandText = (text: string): string => {
    if (!matcher) return text
    matcher.lastIndex = 0
    return text.replace(matcher, (matched) => lookup.get(matched.toLowerCase()) ?? matched)
  }

  const expandMessages = <T extends MessageLike>(messages: T[]): boolean => {
    if (!matcher) return false

    let changedAny = false

    for (let i = 0; i < messages.length; i++) {
      const message = messages[i]
      if (message.role !== "user") continue

      let messageChanged = false
      const nextContent = message.content.map((part) => {
        if (!isTextPart(part)) return part
        const nextText = expandText(part.text)
        if (nextText === part.text) return part
        messageChanged = true
        return { ...part, text: nextText }
      })

      if (messageChanged) {
        messages[i] = { ...message, content: nextContent }
        changedAny = true
      }
    }

    return changedAny
  }

  return { expandText, expandMessages }
}

const defaultExpander = createExpander(ALL_DEFAULT_TRIGGERS)

export function expandText(text: string, triggers?: Readonly<Record<string, string>>): string {
  return triggers ? createExpander(triggers).expandText(text) : defaultExpander.expandText(text)
}

export function expandMessages<T extends MessageLike>(
  messages: T[],
  triggers?: Readonly<Record<string, string>>,
): boolean {
  return triggers ? createExpander(triggers).expandMessages(messages) : defaultExpander.expandMessages(messages)
}
