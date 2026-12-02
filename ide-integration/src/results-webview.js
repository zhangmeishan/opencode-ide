const vscode = acquireVsCodeApi()
const tabs = document.querySelector("#tabs")
const previews = document.querySelector("#previews")
const layout = document.querySelector("#layout")
const empty = document.querySelector("#empty")
const panels = new Map()
const pdfStates = new Map()
let entries = []
let active
let compare = vscode.getState()?.compare === true
function send(action, id) {
  vscode.postMessage({ action, id, compare })
}

function button(label, action, id) {
  const element = document.createElement("button")
  element.textContent = label
  element.onclick = () => {
    if (action === "refresh") {
      const item = panels.get(id)
      if (item?.pdfFrame && new URL(item.pdfFrame.src).origin === window.origin) savePdfState(id, item.pdfFrame)
    }
    send(action, id)
  }
  return element
}

function savePdfState(id, frame) {
  const viewer = frame.contentDocument?.defaultView?.PDFViewerApplication?.pdfViewer
  const container = viewer?.container
  if (!viewer?.pdfDocument || !container) return
  pdfStates.set(id, {
    page: viewer.currentPageNumber,
    scale: viewer.currentScaleValue,
    scrollTop: container.scrollTop,
    scrollLeft: container.scrollLeft,
  })
}

function initializePdf(id, frame, origin) {
  const child = frame.contentWindow
  const options = child.PDFViewerApplicationOptions
  const pdf = child.pdfjsLib
  // LaTeX Workshop's hot reload calls getDocument directly instead of using the
  // viewer's open() path. Supply the same font and rendering resources on reload.
  if (options && typeof pdf?.getDocument === "function") {
    const getDocument = pdf.getDocument
    pdf.getDocument = source => getDocument(typeof source === "object" && source?.url
      ? { ...source, cMapUrl: options.get("cMapUrl"), standardFontDataUrl: options.get("standardFontDataUrl"),
        wasmUrl: options.get("wasmUrl"), useSystemFonts: options.get("useSystemFonts"), useWasm: options.get("useWasm") }
      : source)
  }
  const state = pdfStates.get(id)
  if (state) {
    const app = child.PDFViewerApplication
    // Apply the saved zoom and position after PDF.js has applied its defaults.
    const restore = () => {
      const { pdfViewer } = app
      if (state.scale) pdfViewer.currentScaleValue = state.scale
      if (pdfViewer.pagesCount > 0 && state.page > pdfViewer.pagesCount) {
        pdfViewer.currentPageNumber = pdfViewer.pagesCount
      } else if (pdfViewer.container) {
        pdfViewer.container.scrollTop = state.scrollTop
        pdfViewer.container.scrollLeft = state.scrollLeft
      }
    }
    if (app.isInitialViewSet) restore()
    else app.eventBus.on("documentinit", restore, { once: true })
  }
  child.postMessage({ type: "restore_state", state: state ?? { kind: "not_stored" } }, origin)
}

function addPanel(entry) {
  const panel = document.createElement("section")
  panel.className = "preview"
  panel.setAttribute("role", "tabpanel")
  panel.setAttribute("aria-label", entry.name)
  const header = document.createElement("header")
  header.className = "file-header"
  const title = document.createElement("h2")
  title.textContent = entry.name
  header.append(title, button("刷新", "refresh", entry.id), button("关闭", "close", entry.id))
  const content = document.createElement("div")
  content.className = "content"
  let pdfFrame
  if (entry.pdfUrl) {
    pdfFrame = document.createElement("iframe")
    pdfFrame.className = "pdf"
    pdfFrame.title = entry.name
    pdfFrame.src = entry.pdfUrl
    content.append(pdfFrame)
  } else {
    content.innerHTML = entry.html
  }
  panel.append(header, content)
  return { panel, pdfFrame, revision: entry.revision }
}

function render() {
  const open = new Set(entries.map(entry => entry.id))
  for (const [id, item] of panels) {
    if (!open.has(id)) {
      item.panel.remove()
      panels.delete(id)
      pdfStates.delete(id)
    }
  }
  tabs.replaceChildren()
  for (const entry of entries) {
    const tab = button(entry.name, "select", entry.id)
    tab.title = entry.id
    tab.setAttribute("role", "tab")
    tab.setAttribute("aria-selected", String(entry.id === active))
    tabs.append(tab)
    let item = panels.get(entry.id)
    if (!item || item.revision !== entry.revision) {
      const next = addPanel(entry)
      if (item) item.panel.replaceWith(next.panel)
      else previews.append(next.panel)
      panels.set(entry.id, next)
      item = next
    }
    item.panel.hidden = !compare && entry.id !== active
  }
  empty.hidden = entries.length > 0
  layout.disabled = entries.length < 2
  layout.textContent = compare ? "标签预览" : "并排预览"
  layout.setAttribute("aria-pressed", String(compare))
  previews.classList.toggle("compare", compare)
}

document.querySelectorAll("[data-action]").forEach(element => {
  element.onclick = () => send(element.dataset.action)
})
layout.onclick = () => {
  compare = !compare
  vscode.setState({ compare })
  render()
  send("compare")
}
window.addEventListener("message", ({ data, source, origin }) => {
  for (const [id, { pdfFrame }] of panels) {
    if (!pdfFrame || source !== pdfFrame.contentWindow) continue
    if (origin !== new URL(pdfFrame.src).origin) return
    if (origin === window.origin) {
      if (data?.type === "initialized") initializePdf(id, pdfFrame, origin)
      else if (data?.type === "state") savePdfState(id, pdfFrame)
    } else if (data?.type === "initialized") {
      source.postMessage({ type: "restore_state", state: { kind: "not_stored" } }, origin)
    }
    return
  }
  if (origin === window.origin && data?.type === "results") {
    entries = data.entries
    active = data.active
    render()
  }
})
document.addEventListener("mousedown", event => {
  const macContextClick = event.button === 0 && event.ctrlKey && /Mac/.test(navigator.platform)
  if ((event.button === 2 || macContextClick) && window.getSelection()?.toString()) event.preventDefault()
}, true)
send("ready")
