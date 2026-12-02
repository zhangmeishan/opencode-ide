import { formatComposerFileContent } from "../lib/composer-file-selection"
import type { ComposerPromptPart } from "../../../bridge/types"
import { composerMentions, composerText, ensureTextPart, replaceRange } from "./composer-editor"
import type { ComposerEditorPart } from "./state"

export function promptPartsToComposerParts(parts: ComposerPromptPart[]): ComposerEditorPart[] {
  const next: ComposerEditorPart[] = []

  for (const part of parts) {
    if (part.type === "text") {
      next.push({ type: "text", content: part.text, start: 0, end: 0 })
      continue
    }

    if (part.type === "file") {
      next.push({
        type: "file",
        path: part.path,
        kind: part.kind ?? "file",
        selection: part.selection,
        content: part.source.value || formatComposerFileContent(part.path, part.selection),
        start: 0,
        end: 0,
      })
      next.push({ type: "text", content: " ", start: 0, end: 0 })
      continue
    }

    if (part.type === "resource") {
      next.push({
        type: "resource",
        uri: part.uri,
        name: part.name,
        clientName: part.clientName,
        mimeType: part.mimeType,
        content: part.source.value,
        start: 0,
        end: 0,
      })
      next.push({ type: "text", content: " ", start: 0, end: 0 })
      continue
    }

    if (part.type === "image") {
      continue
    }

    next.push({
      type: "agent",
      name: part.name,
      content: part.source?.value ?? `@${part.name}`,
      start: 0,
      end: 0,
    })
    next.push({ type: "text", content: " ", start: 0, end: 0 })
  }

  return ensureTextPart(next)
}

export function mergeRestoredComposerParts(current: ComposerEditorPart[], restored: ComposerPromptPart[]) {
  if (!hasStructuredParts(restored)) {
    return promptPartsToComposerParts(restored)
  }
  return insertComposerContext(current, restored).parts
}

export function insertComposerContext(current: ComposerEditorPart[], restored: ComposerPromptPart[], offset?: number) {
  const next = ensureTextPart(current)
  const draft = composerText(next)
  let cursor = Math.max(0, Math.min(offset ?? draft.length, draft.length))
  const pill = next.find(part => part.type !== "text" && part.start < cursor && cursor < part.end)
  if (pill) cursor = pill.end
  const seen = new Set(composerMentions(next).map(mentionKey))
  const insert: ComposerEditorPart[] = []
  const spacer = { type: "text", content: " ", start: 0, end: 0 } as const

  for (const part of promptPartsToComposerParts(restored)) {
    if (part.type === "text") {
      continue
    }

    const key = editorPartKey(part)
    if (seen.has(key)) {
      continue
    }

    seen.add(key)
    if (insert.length || (cursor > 0 && !/\s/.test(draft[cursor - 1]!))) insert.push(spacer)
    insert.push(part)
  }

  if (!insert.length) return { parts: next, cursor }
  const hasFollowingSpace = draft[cursor] === " "
  if (!hasFollowingSpace) insert.push(spacer)
  return {
    parts: replaceRange(next, cursor, cursor, insert),
    cursor: cursor + composerText(insert).length + Number(hasFollowingSpace),
  }
}

function hasStructuredParts(parts: ComposerPromptPart[]) {
  return parts.some((part) => part.type !== "text" && part.type !== "image")
}

function mentionKey(part: ReturnType<typeof composerMentions>[number]) {
  if (part.type === "agent") {
    return `agent:${part.name}`
  }

  if (part.type === "resource") {
    return `resource:${part.clientName}:${part.uri}`
  }

  return `file:${part.path}:${part.kind ?? "file"}:${part.selection?.startLine ?? ""}:${part.selection?.endLine ?? ""}`
}

function editorPartKey(part: Exclude<ComposerEditorPart, { type: "text" }>) {
  if (part.type === "agent") {
    return `agent:${part.name}`
  }

  if (part.type === "resource") {
    return `resource:${part.clientName}:${part.uri}`
  }

  return `file:${part.path}:${part.kind ?? "file"}:${part.selection?.startLine ?? ""}:${part.selection?.endLine ?? ""}`
}
