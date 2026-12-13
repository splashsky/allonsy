import assert from "node:assert/strict"
import test from "node:test"
import { DEFAULT_EXPANSION, DEFAULT_TRIGGER, expandMessages, expandText } from "../src/expand.ts"

test("expands standalone and inline allons-y! prompts case-insensitively", () => {
  assert.equal(expandText("allons-y!"), DEFAULT_EXPANSION)
  assert.equal(expandText("Allons-y! Build the feature."), `${DEFAULT_EXPANSION} Build the feature.`)
  assert.equal(
    expandText("Refactor auth. ALLONS-Y! Also allons-y!"),
    `Refactor auth. ${DEFAULT_EXPANSION} Also ${DEFAULT_EXPANSION}`,
  )
})

test("leaves unrelated prompts untouched", () => {
  assert.equal(expandText("allons-y without exclamation"), "allons-y without exclamation")
  assert.equal(expandText("Ship it"), "Ship it")
})

test("handles regex metacharacters in trigger and dollar patterns in expansion", () => {
  assert.equal(expandText("Run [go]+ now", "[go]+", "cost is $100 and $&"), "Run cost is $100 and $& now")
  assert.equal(expandText("unchanged", "", "replacement"), "unchanged")
})

test("virtually expands only user text parts and preserves other roles, parts, and metadata", () => {
  const userMessage = {
    role: "user" as const,
    id: "msg-1",
    metadata: { source: "tui" },
    content: [
      { type: "text" as const, text: "Implement login. allons-y!" },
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
    content: [{ type: "text" as const, text: "README mentions allons-y!" }],
  }

  const messages = [userMessage, untouchedUserMessage, assistantMessage, toolMessage]
  const changed = expandMessages(messages)

  assert.equal(changed, true)
  assert.deepEqual(messages[0], {
    role: "user",
    id: "msg-1",
    metadata: { source: "tui" },
    content: [
      { type: "text", text: `Implement login. ${DEFAULT_EXPANSION}` },
      { type: "media", filename: "mockup.png" },
    ],
  })
  // Original message object is not mutated in place
  assert.equal(userMessage.content[0].text, "Implement login. allons-y!")
  // Messages without changes keep exact object identity
  assert.equal(messages[1], untouchedUserMessage)
  assert.equal(messages[2], assistantMessage)
  assert.equal(messages[3], toolMessage)
})

test("returns false when no message changes", () => {
  const messages = [
    { role: "user", content: [{ type: "text", text: "Hello" }] },
    { role: "assistant", content: [{ type: "text", text: "allons-y!" }] },
  ]
  assert.equal(expandMessages(messages), false)
})
