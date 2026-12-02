import assert from "node:assert/strict"
import { test } from "node:test"
import * as vscode from "vscode"
import type { ComposerPromptPart, HostMessage, SessionPanelRef } from "../bridge/types"
import type { EventHub } from "../core/events"
import type { WorkspaceManager } from "../core/workspace"
import type { FocusedSessionStore } from "../sidebar/focused"
import { SessionViewProvider } from "../sidebar/session-view-provider"
import { SessionPanelSerializer } from "../panel/serializer"
import { buildExplorerSeed } from "../core/launch-context"

const ref: SessionPanelRef = { workspaceId: "file:///workspace", dir: "/workspace", sessionId: "session-a" }
const parts: ComposerPromptPart[] = [{ type: "text", text: "@main.tex" }]

function harness(manager?: WorkspaceManager) {
  const messages: HostMessage[] = []
  const selected: SessionPanelRef[] = []
  const provider = new SessionViewProvider(
    vscode.Uri.file("/extension"),
    manager ?? { onDidChange: () => ({ dispose() {} }) } as unknown as WorkspaceManager,
    { onDidEvent: () => ({ dispose() {} }) } as unknown as EventHub,
    {
      onDidChange: () => ({ dispose() {} }),
      selectSession: (next: SessionPanelRef) => selected.push(next),
    } as unknown as FocusedSessionStore,
    { appendLine() {} } as unknown as vscode.OutputChannel,
  )
  const state = provider as unknown as {
    view: vscode.WebviewView
    currentRef?: SessionPanelRef
    ready: boolean
    onMessage(message: { type: "ready" }): void
    push(): Promise<void>
  }
  state.view = {
    webview: {
      html: "",
      asWebviewUri: (uri: vscode.Uri) => uri,
      postMessage: async (message: HostMessage) => { messages.push(message); return true },
    },
  } as unknown as vscode.WebviewView
  if (!manager) state.push = async () => {}
  return { provider, state, messages, selected }
}

test("a newly opened session loads its models independently of a previous in-flight refresh", async () => {
  const next = { ...ref, sessionId: "session-b" }
  const gate = () => {
    let resolve!: () => void
    const promise = new Promise<void>(done => { resolve = done })
    return { promise, resolve }
  }
  const oldRequest = gate()
  const newRequest = gate()
  const requests: string[] = []
  const runtime = {
    name: "Workspace", dir: ref.dir, state: "ready", sessions: new Map(), sessionStatuses: new Map(),
    sdk: {
      session: {
        get: async ({ sessionID }: { sessionID: string }) => {
          requests.push(sessionID)
          await (sessionID === ref.sessionId ? oldRequest.promise : newRequest.promise)
          return { data: { id: sessionID, title: sessionID, time: { created: 1, updated: 1 } } }
        },
        messages: async () => ({ data: [] }),
        children: async () => ({ data: [] }),
      },
      config: { get: async () => ({ data: { model: "demo/model" } }) },
      provider: { list: async () => ({ data: { all: [{ id: "demo", models: { model: { id: "model" } } }] } }) },
    },
  }
  const manager = { get: () => runtime, onDidChange: () => ({ dispose() {} }) } as unknown as WorkspaceManager
  const { provider, state, messages } = harness(manager)
  const tick = () => new Promise<void>(resolve => setImmediate(resolve))
  try {
    await provider.open(ref)
    state.onMessage({ type: "ready" })
    await provider.open(next)
    state.onMessage({ type: "ready" })
    assert.deepEqual(requests, [ref.sessionId, next.sessionId])

    oldRequest.resolve()
    await tick()
    assert.equal(messages.length, 0, "the previous request must not publish or focus the new composer")
    const joined = state.push()
    assert.deepEqual(requests, [ref.sessionId, next.sessionId], "the previous completion must not clear the new request")

    newRequest.resolve()
    await joined
    await tick()
    const snapshots = messages.filter(message => message.type === "snapshot")
    assert.equal(snapshots.length, 1)
    assert.equal(snapshots[0]?.payload.sessionRef.sessionId, next.sessionId)
    assert.equal(snapshots[0]?.payload.status, "ready")
    assert.equal(snapshots[0]?.payload.providers[0]?.id, "demo")
    assert.equal(messages.filter(message => message.type === "focusComposer").length, 1)
  } finally {
    provider.dispose()
    oldRequest.resolve()
    newRequest.resolve()
  }
})

test("opening a session selects the right sidebar session and queues context until ready", async () => {
  const { provider, state, messages, selected } = harness()
  await provider.open(ref, parts)
  assert.deepEqual(selected, [ref])
  assert.deepEqual(state.currentRef, ref)
  assert.deepEqual(messages, [])
  state.onMessage({ type: "ready" })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(messages, [{ type: "restoreComposer", parts, insertAtCursor: true }])
  provider.dispose()
})

test("switching sessions discards pending context from the previous session", async () => {
  const { provider, state, messages } = harness()
  await provider.open(ref, parts)
  await provider.open({ ...ref, sessionId: "session-b" })
  state.onMessage({ type: "ready" })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(messages, [{ type: "focusComposer" }])
  provider.dispose()
})

test("Explorer file context uses the same caret-insertion message without moving focus to the end", async () => {
  const { provider, state, messages } = harness()
  state.currentRef = ref
  state.ready = true
  const seed = buildExplorerSeed({ workspaceId: ref.workspaceId, workspaceDir: ref.dir, filePaths: ["/workspace/data.csv", "/workspace/README.md"] })
  assert.ok(seed)
  await provider.open(ref, seed.parts)
  assert.deepEqual(messages, [{ type: "restoreComposer", parts: seed.parts, insertAtCursor: true }])
  provider.dispose()
})

test("restoring an old editor chat migrates its session to the sidebar and closes the tab", async () => {
  const opened: SessionPanelRef[] = []
  let disposed = false
  const serializer = new SessionPanelSerializer(async next => { opened.push(next) })
  await serializer.deserializeWebviewPanel({ dispose() { disposed = true } } as vscode.WebviewPanel, ref)
  assert.deepEqual(opened, [ref])
  assert.equal(disposed, true)
})
