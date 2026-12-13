export const DEFAULT_TRIGGER = "allons-y!"
export const DEFAULT_EXPANSION =
  "Swarm with Neon. Rubber duck with Hydrogen/Carbon. Commit small and often. Push every milestone."

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function createMatcher(trigger: string): RegExp | undefined {
  if (!trigger) return undefined
  return new RegExp(escapeRegExp(trigger), "gi")
}

export function expandText(text: string, trigger = DEFAULT_TRIGGER, expansion = DEFAULT_EXPANSION): string {
  const matcher = createMatcher(trigger)
  if (!matcher) return text
  return text.replace(matcher, () => expansion)
}

interface TextPartLike {
  readonly type: "text"
  readonly text: string
}

interface NonTextPartLike {
  readonly type: string
}

type PartLike = TextPartLike | NonTextPartLike

interface MessageLike {
  readonly role: string
  readonly content: ReadonlyArray<PartLike>
}

function isTextPart(part: PartLike): part is TextPartLike {
  return part.type === "text" && "text" in part && typeof part.text === "string"
}

export function expandMessages<T extends MessageLike>(
  messages: T[],
  trigger = DEFAULT_TRIGGER,
  expansion = DEFAULT_EXPANSION,
): boolean {
  const matcher = createMatcher(trigger)
  if (!matcher) return false

  let changedAny = false

  for (let i = 0; i < messages.length; i++) {
    const message = messages[i]
    if (message.role !== "user") continue

    let messageChanged = false
    const nextContent = message.content.map((part) => {
      if (!isTextPart(part)) return part
      matcher.lastIndex = 0
      const nextText = part.text.replace(matcher, () => expansion)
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
