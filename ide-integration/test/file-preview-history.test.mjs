import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { runInNewContext } from "node:vm"
import { build } from "esbuild"

const bundle = await build({
  entryPoints: ["ide-integration/src/results.ts"], bundle: true, platform: "node",
  format: "cjs", external: ["vscode"], write: false,
})

class Uri {
  constructor(path) { this.path = path }
  get fsPath() { return this.path }
  toString() { return `file://${this.path}` }
  static parse(value) { return new Uri(new URL(value).pathname) }
  static joinPath(uri, ...parts) { return new Uri([uri.path, ...parts].join("/")) }
}

class FileSystemError extends Error {
  code = "FileNotFound"
}

function previewProject(storagePath, projectPath, files) {
  const stat = async uri => {
    if (!files.has(uri.path)) throw new FileSystemError(uri.path)
    return { type: 1, size: 4 }
  }
  const vscode = {
    Uri, FileSystemError, FileType: { Directory: 2 },
    workspace: { fs: { stat, readFile: async () => Buffer.from("text") } },
    commands: { executeCommand: async () => {} },
  }
  const module = { exports: {} }
  const require = createRequire(import.meta.url)
  runInNewContext(bundle.outputFiles[0].text, {
    module, exports: module.exports, Buffer, TextDecoder,
    require: id => id === "vscode" ? vscode : require(id),
  })
  const results = new module.exports.Results(new Uri("/extension"), new Uri(storagePath), new Uri(projectPath), assert.fail)
  let receive
  let current
  let published
  results.resolveWebviewView({
    webview: {
      asWebviewUri: uri => uri,
      postMessage(message) { current = message; published?.() },
      onDidReceiveMessage(listener) { receive = listener; return { dispose() {} } },
    },
    onDidDispose() {},
  })
  const send = async message => {
    await new Promise(resolve => {
      published = resolve
      receive(message)
    })
    published = undefined
  }
  return {
    open: path => results.open(new Uri(path)),
    close: path => send({ action: "close", id: new Uri(path).toString() }),
    select: path => send({ action: "select", id: new Uri(path).toString() }),
    dispose: () => results.dispose(),
    restore: () => send({ action: "ready" }),
    get tabs() { return Array.from(current.entries, entry => entry.name) },
    get active() { return current.active },
  }
}

test("FilePreview resumes each project's open tabs and selection, skipping deleted or manually closed tabs", { timeout: 5000 }, async t => {
  const directory = await mkdtemp(path.join(tmpdir(), "opencode-preview-history-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const aFiles = new Set(["/a/first.md", "/a/second.md", "/a/deleted.md", "/a/closed.md"])
  const bFiles = new Set(["/b/report.md"])
  const firstA = previewProject(directory, "/a", aFiles)
  for (const file of aFiles) await firstA.open(file)
  await firstA.close("/a/closed.md")
  await firstA.select("/a/first.md")
  firstA.dispose()
  aFiles.delete("/a/deleted.md")

  const firstB = previewProject(directory, "/b", bFiles)
  await firstB.restore()
  assert.deepEqual(firstB.tabs, [])
  await firstB.open("/b/report.md")
  firstB.dispose()

  const reopenedA = previewProject(directory, "/a", aFiles)
  await reopenedA.restore()
  assert.deepEqual(reopenedA.tabs, ["first.md", "second.md"])
  assert.equal(reopenedA.active, "file:///a/first.md")
  reopenedA.dispose()

  aFiles.delete("/a/first.md")
  const remainingA = previewProject(directory, "/a", aFiles)
  await remainingA.restore()
  assert.deepEqual(remainingA.tabs, ["second.md"])
  assert.equal(remainingA.active, "file:///a/second.md")
  remainingA.dispose()

  const reopenedB = previewProject(directory, "/b", bFiles)
  await reopenedB.restore()
  assert.deepEqual(reopenedB.tabs, ["report.md"])
  reopenedB.dispose()
})
