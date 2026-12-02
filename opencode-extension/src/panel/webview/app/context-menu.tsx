import React from "react"

export type ChatMenu = {
  x: number
  y: number
  actions: { label: string; run: () => void }[]
}

export function ChatContextMenu({ menu, onClose }: { menu: ChatMenu; onClose: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const previousFocus = React.useRef<HTMLElement | null>(null)
  const previousSelection = React.useRef<Range | undefined>(undefined)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const selection = window.getSelection()
    previousSelection.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : undefined
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.style.left = `${Math.max(0, Math.min(menu.x, window.innerWidth - element.offsetWidth - 4))}px`
    element.style.top = `${Math.max(0, Math.min(menu.y, window.innerHeight - element.offsetHeight - 4))}px`
    element.querySelector("button")?.focus({ preventScroll: true })
  }, [menu])

  const dismiss = () => {
    previousFocus.current?.focus({ preventScroll: true })
    const range = previousSelection.current
    if (range?.startContainer.isConnected && range.endContainer.isConnected) {
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    }
    onClose()
  }

  React.useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) onClose()
    }
    document.addEventListener("pointerdown", outside, true)
    window.addEventListener("blur", onClose)
    window.addEventListener("resize", onClose)
    return () => {
      document.removeEventListener("pointerdown", outside, true)
      window.removeEventListener("blur", onClose)
      window.removeEventListener("resize", onClose)
    }
  }, [onClose])

  return (
    <div ref={ref} className="oc-chatContextMenu" role="menu" aria-label="OpenCode context menu"
      onContextMenu={event => event.preventDefault()}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault()
          event.stopPropagation()
          dismiss()
        } else if (event.key === "Tab") {
          onClose()
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault()
          const buttons = Array.from(event.currentTarget.querySelectorAll("button"))
          const index = buttons.findIndex(button => button === document.activeElement)
          buttons[(index + buttons.length + (event.key === "ArrowDown" ? 1 : -1)) % buttons.length]?.focus()
        }
      }}>
      {menu.actions.map(action => (
        <button type="button" role="menuitem" key={action.label} onMouseDown={event => event.preventDefault()}
          onClick={() => { action.run(); dismiss() }}>
          {action.label}
        </button>
      ))}
    </div>
  )
}
