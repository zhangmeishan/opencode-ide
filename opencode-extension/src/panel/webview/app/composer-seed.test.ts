import assert from "node:assert/strict"
import { describe, test } from "node:test"

import type { ComposerPromptPart } from "../../../bridge/types"
import { composerMentions, composerText } from "./composer-editor"
import { insertComposerContext, mergeRestoredComposerParts, promptPartsToComposerParts } from "./composer-seed"

describe("mergeRestoredComposerParts", () => {
  test("appends unique ask-about file mentions instead of replacing the current draft", () => {
    const current = promptPartsToComposerParts([
      filePart("src/a.ts"),
      { type: "text", text: "please review" },
    ])

    const next = mergeRestoredComposerParts(current, [
      filePart("src/a.ts"),
      filePart("src/b.ts"),
    ])

    assert.equal(composerText(next), "@src/a.ts please review @src/b.ts ")
    assert.deepEqual(composerMentions(next).filter((item) => item.type === "file").map((item) => item.path), ["src/a.ts", "src/b.ts"])
  })

  test("replaces the composer when restoring plain text only", () => {
    const current = promptPartsToComposerParts([
      filePart("src/a.ts"),
      { type: "text", text: "keep me" },
    ])

    const next = mergeRestoredComposerParts(current, [{
      type: "text",
      text: "echo hello",
    }])

    assert.equal(composerText(next), "echo hello")
    assert.deepEqual(composerMentions(next), [])
  })
})

test("inserts Ask About Selection at the saved caret without losing the surrounding draft", () => {
  const current = promptPartsToComposerParts([{ type: "text", text: "Explain this next" }, filePart("src/other.ts")])
  const selected = { ...filePart("src/main.ts"), selection: { startLine: 2, endLine: 4 }, source: { value: "@src/main.ts#2-4", start: 0, end: 16 } }
  const next = insertComposerContext(current, [selected, filePart("README.md")], 7)
  assert.equal(composerText(next.parts), "Explain @src/main.ts#2-4 @README.md this next@src/other.ts ")
  assert.equal(composerText(next.parts).slice(next.cursor), "this next@src/other.ts ")
  assert.deepEqual(composerMentions(next.parts)[0], { type: "file", path: "src/main.ts", kind: "file", selection: { startLine: 2, endLine: 4 }, content: "@src/main.ts#2-4", start: 8, end: 24 })
})

test("keeps the caret when a reference is already in the draft and never splits an existing file pill", () => {
  const current = promptPartsToComposerParts([filePart("src/a.ts"), { type: "text", text: "review" }])
  const duplicate = insertComposerContext(current, [filePart("src/a.ts")], 0)
  assert.equal(duplicate.cursor, 0)
  assert.deepEqual(duplicate.parts, current)
  const next = insertComposerContext(current, [filePart("src/b.ts")], 2)
  assert.equal(composerText(next.parts), "@src/a.ts @src/b.ts review")
  assert.deepEqual(composerMentions(next.parts).map(part => part.type === "file" && part.path), ["src/a.ts", "src/b.ts"])
})

function filePart(path: string): Extract<ComposerPromptPart, { type: "file" }> {
  return {
    type: "file",
    path,
    kind: "file",
    source: {
      value: `@${path}`,
      start: 0,
      end: path.length + 1,
    },
  }
}
