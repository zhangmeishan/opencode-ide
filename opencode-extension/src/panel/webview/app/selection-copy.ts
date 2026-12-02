let copyingViaCommand = false

export async function writeTextClipboard(
  text: string,
  write: ((value: string) => Promise<void>) | undefined = globalThis.navigator?.clipboard?.writeText?.bind(globalThis.navigator.clipboard),
  fallback = copyWithCommand,
) {
  if (write) {
    try { await write(text); return } catch { /* Try the synchronous clipboard API. */ }
  }
  if (!fallback(text)) throw new Error("Could not write to the clipboard")
}

function copyWithCommand(text: string) {
  const selection = window.getSelection()
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : undefined
  const focused = document.activeElement
  const input = document.createElement("textarea")
  input.className = "oc-copyScratchpad"
  input.readOnly = true
  input.value = text
  document.body.append(input)
  copyingViaCommand = true
  try {
    input.focus({ preventScroll: true })
    input.select()
    return document.execCommand("copy")
  } finally {
    copyingViaCommand = false
    input.remove()
    if (focused instanceof HTMLElement) focused.focus({ preventScroll: true })
    if (range && selection) {
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }
}

export function bindSelectionCopy(
  target: EventTarget,
  selectedText: () => string,
  copy: (text: string) => void,
  setContextSelection?: (text: string, event: Event) => void,
) {
  let mouseSelection = ""
  let mouseTime = -Infinity
  const onMouseDown = (event: Event) => {
    mouseSelection = ""
    const mouse = event as MouseEvent
    const macContextClick = mouse.button === 0 && mouse.ctrlKey && /Mac/.test(globalThis.navigator?.platform ?? "")
    if (mouse.button !== 2 && !macContextClick) return
    mouseSelection = selectedText()
    mouseTime = event.timeStamp
    if (mouseSelection) event.preventDefault()
  }
  const onContextMenu = (event: Event) => {
    const text = event.timeStamp - mouseTime < 1000 ? mouseSelection || selectedText() : selectedText()
    mouseSelection = ""
    setContextSelection?.(text, event)
  }
  const onCopy = (event: Event) => {
    if (copyingViaCommand) return
    const text = selectedText()
    if (!text) return
    event.preventDefault()
    event.stopPropagation()
    copy(text)
  }
  const onKeyDown = (event: Event) => {
    const key = event as KeyboardEvent
    if (key.isComposing || (!key.ctrlKey && !key.metaKey) || key.altKey || key.shiftKey || key.key.toLowerCase() !== "c") return
    onCopy(event)
  }
  target.addEventListener("copy", onCopy, true)
  target.addEventListener("keydown", onKeyDown, true)
  target.addEventListener("mousedown", onMouseDown, true)
  target.addEventListener("contextmenu", onContextMenu, true)
  return () => {
    target.removeEventListener("copy", onCopy, true)
    target.removeEventListener("keydown", onKeyDown, true)
    target.removeEventListener("mousedown", onMouseDown, true)
    target.removeEventListener("contextmenu", onContextMenu, true)
  }
}
