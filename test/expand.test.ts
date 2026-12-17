import assert from "node:assert/strict"
import test from "node:test"
import {
  ALL_DEFAULT_TRIGGERS,
  DEFAULT_EXPANSION,
  DEFAULT_INVARIANTS,
  DEFAULT_TRIGGER,
  DEFAULT_TRIGGERS,
  createExpander,
  expandMessages,
  expandText,
  resolveTriggers,
} from "../src/expand.ts"

test("expands every default trigger case-insensitively", () => {
  for (const [trigger, expansion] of Object.entries(DEFAULT_TRIGGERS)) {
    assert.equal(expandText(trigger), expansion)
    assert.equal(expandText(trigger.toUpperCase()), expansion)
    assert.equal(expandText(`Do the thing. ${trigger}`), `Do the thing. ${expansion}`)
  }
})

test("stacks multiple triggers in a single prompt", () => {
  assert.equal(
    expandText("Refactor parser. allons-y! nonpareil! veritas!"),
    `Refactor parser. ${DEFAULT_TRIGGERS["allons-y!"]} ${DEFAULT_TRIGGERS["nonpareil!"]} ${DEFAULT_TRIGGERS["veritas!"]}`,
  )
})

test("carte blanche! expands to all triggers combined and misspelled variants do not match", () => {
  const expected = Object.values(DEFAULT_TRIGGERS).join(" ")
  assert.equal(expandText("carte blanche!"), expected)
  assert.equal(expandText("Carte Blanche! Build it."), `${expected} Build it.`)
  assert.equal(ALL_DEFAULT_TRIGGERS["carte blanche!"], expected)
  assert.equal(expandText("carte blance!"), "carte blance!")
})

test("leaves unrelated prompts untouched", () => {
  assert.equal(expandText("allons-y without exclamation"), "allons-y without exclamation")
  assert.equal(expandText("nonpareil without bang"), "nonpareil without bang")
  assert.equal(expandText("Ship it"), "Ship it")
})

test("handles regex metacharacters, dollar patterns, and avoids double-expanding", () => {
  const expander = createExpander({
    "[go]+": "cost is $100 and $& plus next!",
    "next!": "SHOULD NOT DOUBLE EXPAND",
  })
  assert.equal(expander.expandText("Run [go]+ now"), "Run cost is $100 and $& plus next! now")
  assert.equal(createExpander({ "": "ignored" }).expandText("unchanged"), "unchanged")
})

test("resolveTriggers updates carte blanche! when triggers are added or overridden", () => {
  const resolved = resolveTriggers({
    "nonpareil!": "Custom audit.",
    "presto!": "Optimize startup time.",
  })
  assert.equal(resolved["nonpareil!"], "Custom audit.")
  assert.equal(resolved["presto!"], "Optimize startup time.")
  assert.ok(resolved["carte blanche!"].includes("Custom audit."))
  assert.ok(resolved["carte blanche!"].includes("Optimize startup time."))
})

test("virtually expands only user text parts and preserves other roles, parts, and metadata", () => {
  const userMessage = {
    role: "user" as const,
    id: "msg-1",
    metadata: { source: "tui" },
    content: [
      { type: "text" as const, text: "Implement login. allons-y! nonpareil!" },
      { type: "media" as const, filename: "mockup.png" },
    ],
  }
  const untouchedUserMessage = {
    role: "user" as const,
    id: "msg-2",
    content: [{ type: "text" as const, text: "No trigger here" }],
  }
  const assistantMessage = {
    role: "assistant" as const,
    content: [{ type: "text" as const, text: `The trigger is "${DEFAULT_TRIGGER}".` }],
  }
  const toolMessage = {
    role: "tool" as const,
    content: [{ type: "text" as const, text: "README mentions carte blanche! and allons-y!" }],
  }

  const messages = [userMessage, untouchedUserMessage, assistantMessage, toolMessage]
  const changed = expandMessages(messages)

  assert.equal(changed, true)
  assert.deepEqual(messages[0], {
    role: "user",
    id: "msg-1",
    metadata: { source: "tui" },
    content: [
      {
        type: "text",
        text: `Implement login. ${DEFAULT_EXPANSION} ${DEFAULT_TRIGGERS["nonpareil!"]}`,
      },
      { type: "media", filename: "mockup.png" },
    ],
  })
  assert.equal(userMessage.content[0].text, "Implement login. allons-y! nonpareil!")
  assert.equal(messages[1], untouchedUserMessage)
  assert.equal(messages[2], assistantMessage)
  assert.equal(messages[3], toolMessage)
})

test("returns false when no message changes", () => {
  const messages = [
    { role: "user", content: [{ type: "text", text: "Hello" }] },
    { role: "assistant", content: [{ type: "text", text: "carte blanche!" }] },
  ]
  assert.equal(expandMessages(messages), false)
})

test("default invariants and review triggers reflect core model roles", () => {
  for (const text of [DEFAULT_INVARIANTS, DEFAULT_TRIGGERS["allons-y!"]]) {
    assert.match(text, /Gemini 4 Neon/)
    assert.match(text, /DeepSeek V4\.1 Flash 1214/)
    assert.match(text, /Hydrogen/)
    assert.match(text, /Carbon only in exceptional cases/)
  }

  assert.match(DEFAULT_TRIGGERS["j'accuse!"], /Hydrogen/)
  assert.match(DEFAULT_TRIGGERS["j'accuse!"], /Carbon only in exceptional cases/)
})
