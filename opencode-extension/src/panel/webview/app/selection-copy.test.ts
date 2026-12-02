import assert from "node:assert/strict"
import { test } from "node:test"
import { bindSelectionCopy, writeTextClipboard } from "./selection-copy"

test("copies arbitrary selected text through the host for shortcuts and native Copy events", () => {
  const target = new EventTarget()
  const copied: string[] = []
  let selection = "Selected output\n第二行"
  const dispose = bindSelectionCopy(target, () => selection, (text) => copied.push(text))
  const key = new Event("keydown", { cancelable: true })
  Object.assign(key, { key: "c", ctrlKey: true, altKey: false, shiftKey: false, metaKey: false, isComposing: false })
  target.dispatchEvent(key)
  assert.equal(key.defaultPrevented, true)
  const copy = new Event("copy", { cancelable: true })
  target.dispatchEvent(copy)
  assert.equal(copy.defaultPrevented, true)
  const mac = new Event("keydown", { cancelable: true })
  Object.assign(mac, { key: "c", ctrlKey: false, metaKey: true, altKey: false, shiftKey: false })
  target.dispatchEvent(mac)
  assert.equal(mac.defaultPrevented, true)
  assert.deepEqual(copied, [selection, selection, selection])
  selection = ""
  const empty = new Event("copy", { cancelable: true })
  target.dispatchEvent(empty)
  assert.equal(empty.defaultPrevented, false)
  dispose()
  selection = "after disposal"
  target.dispatchEvent(new Event("copy"))
  assert.equal(copied.length, 3)
})

test("preserves cut, paste, and modified shortcuts", () => {
  const target = new EventTarget()
  const copied: string[] = []
  const dispose = bindSelectionCopy(target, () => "selected", (text) => copied.push(text))
  for (const [key, altKey, shiftKey] of [["x", false, false], ["v", false, false], ["c", true, false], ["c", false, true]] as const) {
    const event = new Event("keydown", { cancelable: true })
    Object.assign(event, { key, ctrlKey: true, metaKey: false, altKey, shiftKey })
    target.dispatchEvent(event)
    assert.equal(event.defaultPrevented, false)
  }
  assert.deepEqual(copied, [])
  dispose()
})

test("right mouse down keeps the selection and supplies the clicked menu with its original text", () => {
  const target = new EventTarget()
  let selection = "selected before menu focus"
  let contextText: string | undefined
  const dispose = bindSelectionCopy(target, () => selection, () => {}, text => { contextText = text })
  const mouseDown = (button: number) => Object.assign(new Event("mousedown", { cancelable: true }), { button })
  const unselected = mouseDown(0)
  target.dispatchEvent(unselected)
  assert.equal(unselected.defaultPrevented, false)
  const right = mouseDown(2)
  target.dispatchEvent(right)
  assert.equal(right.defaultPrevented, true)
  selection = ""
  target.dispatchEvent(new Event("contextmenu"))
  assert.equal(contextText, "selected before menu focus")
  target.dispatchEvent(mouseDown(2))
  target.dispatchEvent(new Event("contextmenu"))
  assert.equal(contextText, "")
  dispose()
})

test("clipboard writes preserve the selected text and fall back when the browser rejects a write", async () => {
  const writes: string[] = []
  const text = "  selected\n模型回复"
  await writeTextClipboard(text, async value => { writes.push(value); throw new Error("Denied") }, value => { writes.push(value); return true })
  assert.deepEqual(writes, [text, text])
  await assert.rejects(writeTextClipboard(text, undefined, () => false), /clipboard/i)
})
