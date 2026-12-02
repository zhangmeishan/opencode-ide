import assert from "node:assert/strict"
import { chromium } from "playwright"

const url = process.env.OPENCODE_IDE_URL || "http://127.0.0.1:3100/"
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ["--no-sandbox"] })
try {
  const context = await browser.newContext({ permissions: ["clipboard-read", "clipboard-write"] })
  const page = await context.newPage()
  await page.goto(url)
  if (await page.locator('form[action="/login"]').isVisible()) {
    await page.locator('[name="username"]').fill(process.env.OPENCODE_IDE_USERNAME)
    await page.locator('[name="password"]').fill(process.env.OPENCODE_IDE_PASSWORD)
    await page.locator('form[action="/login"] button').click()
  }
  await page.locator(".monaco-workbench").waitFor({ timeout: 60000 })
  const trust = page.getByRole("button", { name: /Yes, I trust/ })
  const sidebar = page.locator('[id="workbench.parts.auxiliarybar"]')
  if (await trust.waitFor({ timeout: 8000 }).then(() => true, () => false)) await trust.click()
  await sidebar.waitFor()
  const command = async title => {
    await page.keyboard.press("F1")
    const input = page.locator(".quick-input-widget input")
    await input.fill(`>${title}`)
    await page.locator(".quick-input-list .monaco-list-row").filter({ hasText: title }).first().click()
  }
  if (await page.getByText(/Restricted Mode is intended for safe code browsing/).isVisible()) {
    await command("Workspaces: Manage Workspace Trust")
    await page.getByRole("button", { name: "Trust", exact: true }).click()
    if (await trust.isVisible()) await trust.click()
  }
  let chat
  const deadline = Date.now() + 45000
  while (!chat && Date.now() < deadline) {
    for (const frame of page.frames()) {
      if (await frame.locator(".oc-transcript").getByText("Initial test response", { exact: true }).isVisible().catch(() => false)) chat = frame
    }
    if (!chat) await page.waitForTimeout(250)
  }
  assert.ok(chat, `Expected the mock assistant response in the chat sidebar: ${await page.locator("body").innerText()}`)
  const response = chat.getByText("Initial test response", { exact: true })
  const selection = await response.evaluate(element => {
    const selection = window.getSelection()
    selection.setBaseAndExtent(element.firstChild, 8, element.firstChild, 21)
    return selection.toString()
  })
  assert.equal(selection, "test response")
  const readText = expected => page.waitForFunction(value => navigator.clipboard.readText().then(text => text === value), expected, { timeout: 5000 })
  const sentinel = () => page.evaluate(() => navigator.clipboard.writeText("Clipboard sentinel"))
  const menu = chat.getByRole("menu", { name: "OpenCode context menu" })
  await sentinel()
  await response.click({ button: "right" })
  await menu.getByRole("menuitem", { name: "Copy", exact: true }).click()
  await readText(selection)
  await menu.waitFor({ state: "hidden" })

  await sentinel()
  await response.click({ button: "right" })
  await chat.getByRole("menuitem", { name: "Copy", exact: true }).press("Escape")
  await menu.waitFor({ state: "hidden" })
  await readText("Clipboard sentinel")
  await response.click({ button: "right" })
  await chat.getByRole("menuitem", { name: "Copy", exact: true }).press("Enter")
  await readText(selection)

  await sentinel()
  const code = chat.getByRole("button", { name: "Copy code", exact: true })
  const codeText = await code.getAttribute("data-copy-code")
  assert.ok(codeText?.includes("clipboard fixture line"))
  await code.click()
  await readText(codeText)
  await chat.locator(".oc-assistantReplyCopyBtn").click()
  await page.waitForFunction(() => navigator.clipboard.readText().then(text => text.includes("Initial test response") && text.includes("clipboard fixture line")))

  await chat.getByRole("button", { name: "Preview clipboard-fixture.png", exact: true }).click()
  const image = chat.locator(".oc-imagePreviewImg")
  await image.click({ button: "right" })
  await menu.getByRole("menuitem", { name: "Copy Image", exact: true }).click()
  await page.waitForFunction(async () => (await navigator.clipboard.read()).some(item => item.types.includes("image/png")), undefined, { timeout: 5000 })
  await image.click({ button: "right" })
  const download = page.waitForEvent("download", { timeout: 5000 })
  await menu.getByRole("menuitem", { name: "Save Image", exact: true }).click()
  const saved = await download
  assert.equal(saved.suggestedFilename(), "clipboard-fixture.png")
  assert.equal(await saved.failure(), null)
  console.log("Chat clipboard passed: partial reply, keyboard menu, dismiss, code and full reply copy, image copy and download")
} finally {
  await browser.close()
}
