import * as path from "node:path"
import * as vscode from "vscode"

type SidebarPanel = {
  readonly visible: boolean
  reveal(): void
  onDidDispose: vscode.Event<void>
}

// LaTeX Workshop's browser viewer already implements bookmarks, file refresh and
// SyncTeX. Its extension API does not expose an embeddable viewer, so keep the
// small, version-tested adapter to its server and panel registry here.
export async function prepareLatexPreview(uri: vscode.Uri) {
  const latex = vscode.extensions.getExtension("james-yu.latex-workshop")
  if (!latex) throw new Error("PDF 预览需要在 code-server 安装并启用 LaTeX Workshop。")
  await latex.activate()
  if (uri.scheme !== "file" && uri.scheme !== "vscode-remote") throw new Error("LaTeX Workshop 仅支持预览服务器上的 PDF 文件。")
  const pdf = vscode.Uri.file(uri.fsPath)
  const server: { initialized(): Promise<void>; getUrl(uri: vscode.Uri): Promise<{ url: string }> } =
    require(path.join(latex.extensionPath, "out/src/preview/server.js"))
  const manager: { insert(panel: { pdfUri: vscode.Uri; webviewPanel: SidebarPanel }): unknown } =
    require(path.join(latex.extensionPath, "out/src/preview/viewer/pdfviewermanager.js"))
  await server.initialized()
  const { url } = await server.getUrl(pdf)
  const parsed = new URL(url)
  if (!["https:", "http:"].includes(parsed.protocol) || !parsed.pathname.endsWith("/viewer.html")) {
    throw new Error("LaTeX Workshop 未返回可用的 PDF 查看器地址。")
  }
  return {
    url: parsed.href,
    attach(panel: SidebarPanel) { manager.insert({ pdfUri: pdf, webviewPanel: panel }) },
  }
}
