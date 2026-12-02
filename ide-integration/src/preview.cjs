const path = require("node:path")
const MarkdownIt = require("markdown-it")

const markdown = new MarkdownIt({ html: false })
const markdownExtensions = new Set([".md", ".markdown", ".mdown", ".mkd"])

const images = new Map(Object.entries({
  ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".gif": "gif",
  ".webp": "webp", ".bmp": "bmp", ".svg": "svg+xml", ".avif": "avif",
}))
const maxPreviewBytes = 5 * 1024 * 1024

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])
}

function renderPreview(name, bytes) {
  if (bytes.byteLength > maxPreviewBytes) return "<p>文件过大，预览限制为 5 MiB。</p>"
  const extension = path.extname(name).toLowerCase()
  const imageType = images.get(extension)
  if (imageType) return `<img alt="${escapeHtml(name)}" src="data:image/${imageType};base64,${bytes.toString("base64")}">`
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) throw new Error("binary data")
    if (markdownExtensions.has(extension)) return `<article class="markdown">${markdown.render(text)}</article>`
    if (extension === ".html" || extension === ".htm") {
      const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`
      const document = `<!doctype html>${policy}${text.replace(/^\s*<!doctype\s+html\s*>/i, "")}`
      return `<iframe class="report" sandbox title="${escapeHtml(name)}" srcdoc="${escapeHtml(document)}"></iframe>`
    }
    return `<pre>${escapeHtml(text)}</pre>`
  } catch {
    return "<p>不支持预览此二进制文件或非 UTF-8 文本。</p>"
  }
}

module.exports = { escapeHtml, maxPreviewBytes, renderPreview }
