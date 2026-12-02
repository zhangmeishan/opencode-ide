import * as vscode from "vscode"
import { createHash, randomBytes } from "node:crypto"
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import * as path from "node:path"
import { escapeHtml, maxPreviewBytes, renderPreview } from "./preview.cjs"
import { prepareLatexPreview } from "./latex-results"

export const resultsViewId = "opencode-ide.resultsView"
export const legacyResultsViewType = "opencode-ide.results"

type Preview = { name: string; revision: number; html: string; pdfUrl?: string }
type Result = { uri: vscode.Uri; preview: Preview; pdfPanel?: vscode.EventEmitter<void> }
type PreviewHistory = { files: string[]; active?: string }

export class Results implements vscode.WebviewViewProvider, vscode.Disposable {
  private view?: vscode.WebviewView
  private readonly results = new Map<string, Result>()
  private active?: string
  private compare = false
  private revision = 0
  private restoration?: Promise<void>
  private historyWrite = Promise.resolve()
  private readonly historyPath?: string
  private disposed = false

  constructor(private readonly extensionUri: vscode.Uri, storageUri: vscode.Uri, projectUri: vscode.Uri | undefined, private readonly log: (message: string) => void) {
    if (!projectUri) return
    // Remote extension hosts can overlap during reload and get different workspace storage directories.
    const key = createHash("sha256").update(projectUri.toString()).digest("hex")
    this.historyPath = path.join(storageUri.fsPath, "file-preview", `${key}.json`)
  }

  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view
    const dist = vscode.Uri.joinPath(this.extensionUri, "dist")
    view.webview.options = { enableScripts: true, localResourceRoots: [dist] }
    const asset = (...segments: string[]) => view.webview.asWebviewUri(vscode.Uri.joinPath(dist, ...segments))
    const nonce = randomBytes(16).toString("hex")
    const csp = view.webview.cspSource
    const messages = view.webview.onDidReceiveMessage((message: unknown) => {
      if (!message || typeof message !== "object" || !("action" in message)) return
      const id = "id" in message && typeof message.id === "string" ? message.id : ""
      const result = this.results.get(id)
      switch (message.action) {
        case "ready":
          this.compare = "compare" in message && message.compare === true
          void this.restore().then(() => this.publish())
          break
        case "compare": this.compare = "compare" in message && message.compare === true; this.publish(); break
        case "pick": void vscode.commands.executeCommand("opencode-ide.openResult"); break
        case "chat": void vscode.commands.executeCommand("opencode-ide.openAgent"); break
        case "terminal": void vscode.commands.executeCommand("opencode-ide.openTerminal"); break
        case "select": if (result) { this.active = id; void this.saveHistory().then(() => this.publish()) } break
        case "close": if (result) void this.close(id, result); break
        case "refresh": if (result) void this.load(id, result); break
      }
    })
    view.onDidDispose(() => {
      messages.dispose()
      if (this.view === view) this.view = undefined
    })
    view.webview.html = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src ${csp} 'unsafe-inline'; script-src 'nonce-${nonce}'; frame-src 'self' about:">
<link rel="stylesheet" href="${asset("results.css")}"></head><body>
<header class="toolbar"><button data-action="pick">添加文件</button><button id="layout" aria-pressed="false">并排预览</button><button data-action="terminal">终端</button><button data-action="chat">返回聊天</button></header>
<nav id="tabs" role="tablist" aria-label="结果文件"></nav><p id="empty">选择程序生成的文件预览。标准输出仍可在底部终端查看。</p><main id="previews"></main>
<script nonce="${nonce}" src="${asset("results.js")}"></script></body></html>`
  }

  async show() {
    await vscode.commands.executeCommand(`${resultsViewId}.focus`)
  }

  async open(uri?: vscode.Uri, selection?: vscode.Uri[]) {
    const selected = selection?.length ? selection.filter(item => item instanceof vscode.Uri) : uri instanceof vscode.Uri ? [uri] :
      await vscode.window.showOpenDialog({ canSelectMany: true, openLabel: "预览运行结果" })
    if (!selected?.length) return
    await this.restore()
    if (this.disposed) return
    const pending: Promise<void>[] = []
    for (const item of selected) {
      const id = item.toString()
      this.active = id
      if (this.results.has(id)) continue
      pending.push(this.load(id, this.add(item)))
    }
    await this.saveHistory()
    this.publish()
    await this.show()
    await Promise.all(pending)
  }

  dispose() {
    this.disposed = true
    for (const result of this.results.values()) this.disposePdf(result)
    this.results.clear()
    this.active = undefined
  }

  private restore() {
    return this.restoration ??= this.restoreHistory().catch(error => this.log(`Restoring FilePreview: ${String(error)}`))
  }

  private async restoreHistory() {
    if (!this.historyPath) return
    let history: PreviewHistory
    try {
      history = JSON.parse(await readFile(this.historyPath, "utf8"))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return
      throw error
    }
    if (!Array.isArray(history?.files) || !history.files.length) return
    const ids = [...new Set(history.files.filter(id => typeof id === "string"))]
    const candidates = await Promise.all(ids.map(async id => {
      let uri: vscode.Uri
      try { uri = vscode.Uri.parse(id, true) } catch { return }
      try {
        const stat = await vscode.workspace.fs.stat(uri)
        if (stat.type & vscode.FileType.Directory) return
      } catch (error) {
        if (this.isMissing(error)) return
      }
      return uri
    }))
    if (this.disposed) return
    for (const uri of candidates) if (uri) this.add(uri)
    this.active = history.active && this.results.has(history.active) ? history.active : this.results.keys().next().value
    if (history.files.length !== this.results.size || this.active !== history.active) await this.saveHistory()
    for (const [id, result] of this.results) void this.load(id, result)
  }

  private add(uri: vscode.Uri) {
    const name = uri.path.split("/").pop() || uri.path
    const result = { uri, preview: { name, revision: ++this.revision, html: "<p>正在读取文件…</p>" } }
    this.results.set(uri.toString(), result)
    return result
  }

  private async close(id: string, result: Result) {
    const ids = [...this.results.keys()]
    const index = ids.indexOf(id)
    this.results.delete(id)
    this.disposePdf(result)
    if (this.active === id) this.active = ids[index + 1] ?? ids[index - 1]
    await this.saveHistory()
    this.publish()
  }

  private saveHistory() {
    const destination = this.historyPath
    if (!destination) return Promise.resolve()
    const history: PreviewHistory = { files: [...this.results.keys()], active: this.active }
    this.historyWrite = this.historyWrite.then(async () => {
      const temp = `${destination}.${randomBytes(8).toString("hex")}.tmp`
      await mkdir(path.dirname(destination), { recursive: true })
      try {
        await writeFile(temp, JSON.stringify(history), { mode: 0o600 })
        await rename(temp, destination)
      } finally {
        await rm(temp, { force: true })
      }
    }).catch(error => this.log(`Saving FilePreview: ${String(error)}`))
    return this.historyWrite
  }

  private isMissing(error: unknown) {
    return error instanceof vscode.FileSystemError && error.code === "FileNotFound"
  }

  private disposePdf(result: Result) {
    result.pdfPanel?.fire()
    result.pdfPanel?.dispose()
    result.pdfPanel = undefined
  }

  private async load(id: string, result: Result) {
    this.disposePdf(result)
    const { name } = result.preview
    const revision = ++this.revision
    result.preview = { name, revision, html: "<p>正在读取文件…</p>" }
    this.publish()
    let preview: Preview
    try {
      const stat = await vscode.workspace.fs.stat(result.uri)
      if (/\.pdf$/i.test(name)) {
        const pdf = await prepareLatexPreview(result.uri)
        if (this.results.get(id) !== result || result.preview.revision !== revision) return
        const disposed = result.pdfPanel = new vscode.EventEmitter<void>()
        const results = this
        pdf.attach({
          get visible() { return !!results.view?.visible && (results.compare || results.active === id) },
          reveal() {
            results.active = id
            void results.saveHistory()
            results.publish()
            results.view?.show(true)
          },
          onDidDispose: disposed.event,
        })
        preview = { name, revision, html: "", pdfUrl: pdf.url }
      } else {
        const bytes = stat.size > maxPreviewBytes ? undefined : Buffer.from(await vscode.workspace.fs.readFile(result.uri))
        preview = { name, revision, html: bytes ? renderPreview(name, bytes) : "<p>文件过大，无法在 FilePreview 中预览。</p>" }
      }
    } catch (error) {
      if (this.results.get(id) !== result || result.preview.revision !== revision) return
      if (this.isMissing(error)) {
        await this.close(id, result)
        return
      }
      this.disposePdf(result)
      preview = { name, revision, html: `<p>无法读取文件：${escapeHtml(error instanceof Error ? error.message : String(error))}</p>` }
    }
    if (this.results.get(id) !== result || result.preview.revision !== revision) return
    result.preview = { ...preview, revision: ++this.revision }
    this.publish()
  }

  private publish() {
    void this.view?.webview.postMessage({ type: "results", active: this.active, entries: [...this.results].map(([id, { preview }]) => ({ id, ...preview })) })
  }
}
