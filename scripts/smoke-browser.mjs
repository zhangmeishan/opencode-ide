import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { execFile } from "node:child_process"
import path from "node:path"
import { promisify } from "node:util"
import { chromium } from "playwright"
import { root } from "./common.mjs"

const output = path.join(root, "test-results")
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true, args: ["--no-sandbox"] })
const context = await browser.newContext({ viewport: { width: 1720, height: 1000 } })
const page = await context.newPage()
const errors = []
page.on("pageerror", error => errors.push(error.message))
const consoleErrors = []
page.on("console", message => { if (message.type() === "error" && /pdf|wasm|security policy/i.test(message.text())) consoleErrors.push(message.text()) })
page.on("response", response => { if (response.status() >= 400 && /viewer\.html|\/pdf\//.test(response.url())) consoleErrors.push(`${response.status()} ${response.url()}`) })

async function command(title, opensPicker = false) {
  await page.waitForTimeout(800)
  await page.keyboard.press("Escape")
  await page.locator(".titlebar").click({ position: { x: 350, y: 12 } })
  await page.keyboard.press("F1")
  const input = page.locator(".quick-input-widget input")
  await input.fill(`>${title}`)
  await page.locator(".quick-input-list .monaco-list-row").filter({ hasText: title }).first().waitFor({ state: "visible", timeout: 15000 })
  await page.locator(".quick-input-list .monaco-list-row").filter({ hasText: title }).first().click()
  if (!opensPicker) await input.waitFor({ state: "hidden" })
  await page.waitForTimeout(800)
}

try {
  await page.goto(process.env.OPENCODE_IDE_URL || `http://127.0.0.1:3100/?folder=${encodeURIComponent(path.join(root, "examples/python-demo"))}`)
  const login = page.locator('form[action="/login"]')
  if (await login.isVisible({ timeout: 3000 }).catch(() => false)) {
    if (!process.env.OPENCODE_IDE_USERNAME || !process.env.OPENCODE_IDE_PASSWORD) throw new Error("Set OPENCODE_IDE_USERNAME and OPENCODE_IDE_PASSWORD for the authenticated browser test")
    await login.locator('[name="username"]').fill(process.env.OPENCODE_IDE_USERNAME)
    await login.locator('[name="password"]').fill(process.env.OPENCODE_IDE_PASSWORD)
    await login.getByRole("button", { name: /登录|sign in/i }).click()
  }
  await page.locator(".monaco-workbench").waitFor({ timeout: 60000 })
  if (page.url().includes("/login")) await page.waitForURL(url => !url.pathname.includes("/login"), { timeout: 15000 })
  const trust = page.getByRole("button", { name: /Yes, I trust|是，我信任/ })
  if (await trust.isVisible({ timeout: 3000 }).catch(() => false)) await trust.click()
  await page.getByText("main.py", { exact: true }).first().waitFor({ timeout: 60000 })
  await page.waitForTimeout(5000)
  if (await page.getByText(/Restricted Mode is intended for safe code browsing/).isVisible().catch(() => false)) {
    await command("Workspaces: Manage Workspace Trust")
    await page.getByText(/You trust this (folder|workspace)|You are in Restricted Mode/, { exact: true }).waitFor()
    const grantTrust = page.getByRole("button", { name: "Trust", exact: true })
    if (await grantTrust.isVisible()) await grantTrust.click()
    const confirm = page.getByRole("button", { name: /Trust Folder|Trust Workspace|Yes, I trust/ })
    if (await confirm.isVisible().catch(() => false)) await confirm.click()
  }
  if (process.env.OPENCODE_IDE_EXPECT_AUTO_LAYOUT !== "1") await command("OpenCode IDE: Restore Default Layout")
  await page.locator(".editor-group-container").first().waitFor({ timeout: 60000 })
  await page.locator(".editor-group-container").getByRole("tab", { name: /main\.py/ }).waitFor({ timeout: 60000 })
  assert.equal(await page.locator(".editor-group-container").count(), 1, "Result group stays closed until a result is selected")
  await page.locator('[id="workbench.parts.auxiliarybar"]').waitFor({ state: "visible" })
  await page.locator('[id="workbench.parts.sidebar"]').waitFor({ state: "hidden", timeout: 30000 })
  await page.locator('[id="workbench.parts.panel"]').waitFor({ state: "visible" })
  await page.locator(".editor-group-container").first().getByRole("tab", { name: /main\.py/ }).click()
  await command("File: Revert File")
  await command("OpenCode IDE: Preview in FilePreview", true)
  await page.locator(".quick-input-widget input").waitFor({ state: "visible" })
  await page.keyboard.press("Escape")
  await page.locator(".editor-group-container").first().getByRole("tab", { name: /main\.py/ }).click()
  await page.waitForFunction(() => {
    const frames = [...document.querySelectorAll('iframe')]
    return frames.length >= 2
  })
  const agentFrame = async () => {
    for (const frame of page.frames()) {
      if (await frame.locator(".oc-composerInput").count().catch(() => 0)) return frame
    }
    return undefined
  }
  let agent
  for (let attempt = 0; attempt < 30 && !agent; attempt++) {
    agent = await agentFrame()
    if (!agent) await page.waitForTimeout(500)
  }
  assert.ok(agent, "Original OpenCode composer must render inside the right Webview")
  await agent.getByText("Connecting to workspace", { exact: true }).waitFor({ state: "hidden", timeout: 30000 })
  const assertChatLayout = async () => {
    assert.equal(await page.locator('[id="workbench.parts.auxiliarybar"] .chat-viewpane').count(), 0, "Native Chat must be absent")
    assert.equal(await page.locator('.editor-group-container [role="tab"]').filter({ hasText: /OpenCode|New session/ }).count(), 0, "OpenCode must not open editor tabs")
    const currentAgent = await agentFrame()
    assert.ok(currentAgent, "OpenCode conversation must be available")
    const composerBox = await currentAgent.locator(".oc-composerInput").boundingBox()
    const sidebarBox = await page.locator('[id="workbench.parts.auxiliarybar"]').boundingBox()
    assert.ok(composerBox && sidebarBox && composerBox.x >= sidebarBox.x, "OpenCode composer must be inside the right sidebar")
    assert.equal(await page.locator(".editor-group-container").count(), 1)
  }
  await assertChatLayout()
  const previousSession = await agent.evaluate(() => window.__OPENCODE_INITIAL_STATE__?.sessionRef?.sessionId)
  const quickNew = page.locator('[id="workbench.parts.auxiliarybar"]').getByRole("button", { name: /OpenCode: Quick New Session/ })
  await quickNew.click()
  // Locate the replacement webview rather than treating the old composer's readiness as success.
  let newSession
  for (let i = 0; i < 60 && !newSession; i++) {
    const frame = await agentFrame()
    const session = await frame?.evaluate(() => window.__OPENCODE_INITIAL_STATE__?.sessionRef?.sessionId).catch(() => undefined)
    if (session && session !== previousSession) newSession = frame
    else await page.waitForTimeout(250)
  }
  assert.ok(newSession, "Quick New Session opens a new chat without reselecting it in Sessions")
  await newSession.locator('.oc-composerInput[contenteditable="true"]').waitFor({ timeout: 30000 })
  await newSession.locator(".oc-composerModel").waitFor({ timeout: 30000 })
  await assertChatLayout()
  const composer = newSession.locator(".oc-composerInput")
  const setDraftCaret = async () => {
    await composer.fill("Explain this next")
    await composer.press("Home")
    for (let i = 0; i < "Explain".length; i++) await composer.press("ArrowRight")
    assert.equal(await composer.evaluate(() => window.getSelection().anchorOffset), 7)
  }
  await setDraftCaret()
  const source = page.locator(".editor-group-container .view-lines").first()
  await source.locator(".view-line").first().click()
  await command("OpenCode: Ask About Current File")
  await composer.locator('[data-path="main.py"]').waitFor()
  assert.equal(await composer.textContent(), "Explain @main.py this next")
  await composer.press("X")
  assert.equal(await composer.textContent(), "Explain @main.py Xthis next", "Typing continues just after the inserted reference")

  await setDraftCaret()
  await source.locator(".view-line").first().click()
  await page.keyboard.press("Home")
  await page.keyboard.press("Shift+End")
  await page.keyboard.press("F1")
  const selectionCommand = page.locator(".quick-input-widget input")
  await selectionCommand.fill(">OpenCode: Ask About Selection")
  await page.locator(".quick-input-list .monaco-list-row").filter({ hasText: "OpenCode: Ask About Selection" }).first().waitFor()
  await selectionCommand.press("Enter")
  const selectedFile = composer.locator('[data-path="main.py"][data-start-line="1"]')
  await selectedFile.waitFor()
  assert.equal(await composer.textContent(), `Explain ${await selectedFile.textContent()} this next`)

  await assertChatLayout()
  await page.screenshot({ path: path.join(output, "phase2-workbench.png") })
  const groupsBefore = await page.locator(".editor-group-container").evaluateAll(groups => groups.map(group => ({ width: group.getBoundingClientRect().width, text: group.textContent?.slice(0, 150) })))
  await page.waitForTimeout(6000)
  await page.reload()
  await page.locator(".editor-group-container").first().waitFor({ timeout: 60000 })
  await page.getByText("main.py", { exact: true }).first().waitFor({ timeout: 60000 })
  assert.equal(await page.locator(".editor-group-container").count(), 1)
  await page.locator('[id="workbench.parts.auxiliarybar"]').waitFor({ state: "visible" })
  agent = await agentFrame()
  for (let attempt = 0; attempt < 60 && !agent; attempt++) {
    await page.waitForTimeout(500)
    agent = await agentFrame()
  }
  assert.ok(agent, "OpenCode sidebar composer is restored after reload")
  await agent.getByText("Connecting to workspace", { exact: true }).waitFor({ state: "hidden", timeout: 30000 })
  await assertChatLayout()
  const groupsAfter = await page.locator(".editor-group-container").evaluateAll(groups => groups.map(group => ({ width: group.getBoundingClientRect().width, text: group.textContent?.slice(0, 150) })))
  assert.equal(groupsAfter.length, 1, "Reload keeps the single editor group")
  await page.screenshot({ path: path.join(output, "phase2-restored.png") })
  const report = { url: page.url(), groupsBefore, groupsAfter, pageErrors: errors, checks: ["authenticated workbench", "single editor group", "results closed by default", "original Agent composer and ready session", "native Chat removed", "Quick New Session loads its model without reselecting the session", "Ask About Current File and Selection insert at the saved composer caret after changing focus", "reload persistence"] }
  if (process.env.OPENCODE_IDE_TEST_RESULT === "1") {
    const resultPath = process.env.OPENCODE_IDE_TEST_RESULT_PATH || path.join(root, "examples/python-demo/output/summary.json")
    const selectResult = async file => {
      await command("OpenCode IDE: Preview in FilePreview", true)
      const picker = page.locator(".quick-input-widget")
      await picker.locator("input").fill(file)
      await picker.locator(".monaco-list-row").filter({ hasText: path.basename(file) }).click()
      await picker.getByRole("button", { name: "预览运行结果" }).click()
      await picker.waitFor({ state: "hidden" })
    }
    await selectResult(resultPath)
    const sidebar = page.locator('[id="workbench.parts.auxiliarybar"]')
    const findFrame = async selector => {
      for (let attempt = 0; attempt < 60; attempt++) {
        for (const frame of page.frames()) {
          if (await frame.locator(selector).isVisible().catch(() => false)) return frame
        }
        await page.waitForTimeout(500)
      }
      throw new Error(`Webview content did not become visible: ${selector}`)
    }
    const preview = await findFrame('h2:text-is("summary.json")')
    const previewBox = await preview.locator("h2").boundingBox()
    const sidebarBox = await sidebar.boundingBox()
    assert.ok(previewBox && sidebarBox && previewBox.x >= sidebarBox.x, "FilePreview must render inside the right sidebar")
    assert.match(await preview.locator("pre").innerText(), /"total":\s*150/)
    await preview.locator("pre").evaluate(pre => window.getSelection().selectAllChildren(pre))
    const beforeMenu = await preview.evaluate(() => window.getSelection().toString())
    await preview.getByRole("heading", { name: "summary.json" }).click({ button: "right" })
    assert.equal(await preview.evaluate(() => window.getSelection().toString()), beforeMenu, "Right-click keeps the result text selection")
    await page.keyboard.press("Escape")
    assert.equal(await page.locator(".editor-group-container").first().getByRole("tab", { name: /summary\.json/ }).count(), 0)
    assert.equal(await page.locator(".editor-group-container").first().getByRole("tab", { name: /main\.py/ }).getAttribute("aria-selected"), "true")
    assert.equal(await page.locator(".editor-group-container").count(), 1)
    await page.screenshot({ path: path.join(output, "result-preview.png") })
    await selectResult(path.join(path.dirname(resultPath), "report.html"))
    await preview.getByRole("tab", { name: "summary.json" }).waitFor()
    await preview.getByRole("button", { name: "并排预览" }).click()
    const htmlReport = preview.frameLocator('iframe[title="report.html"]')
    await htmlReport.getByRole("heading", { name: "Python Demo Report" }).waitFor()
    assert.match(await htmlReport.getByRole("table").innerText(), /books\s+60/)
    assert.equal(await preview.locator("pre").isVisible(), true, "JSON and HTML can remain visible together")
    await selectResult(path.resolve(path.dirname(resultPath), "../README.md"))
    const markdown = preview.getByRole("tabpanel", { name: "README.md" })
    await markdown.getByRole("heading", { level: 1, name: "Python 数据汇总示例" }).waitFor()
    assert.equal(await markdown.locator("pre code").first().textContent(), "python3 main.py\n")
    assert.equal(await page.locator(".editor-group-container").getByRole("tab", { name: /README\.md/ }).count(), 0)
    assert.equal(await page.locator(".editor-group-container").getByRole("tab").count(), 1)
    await preview.getByRole("button", { name: "标签预览", exact: true }).click()
    const markdownBody = markdown.locator(".markdown")
    const longSection = await markdownBody.evaluateHandle(article => {
      const section = document.createElement("section")
      for (let i = 0; i < 100; i++) {
        const paragraph = document.createElement("p")
        paragraph.textContent = `Long Markdown preview, paragraph ${i + 1}`
        section.append(paragraph)
      }
      article.append(section)
      return section
    })
    const jsonTab = preview.getByRole("tab", { name: "summary.json", exact: true })
    const markdownTab = preview.getByRole("tab", { name: "README.md", exact: true })
    const tabsBeforeScroll = await jsonTab.boundingBox()
    const content = markdown.locator(".content")
    const contentBox = await content.boundingBox()
    await page.mouse.move(contentBox.x + contentBox.width / 2, contentBox.y + contentBox.height / 2)
    await page.mouse.wheel(0, 2000)
    const scrollTop = await content.evaluate(async element => {
      for (let i = 0; i < 30 && element.scrollTop === 0; i++) await new Promise(requestAnimationFrame)
      return element.scrollTop
    })
    assert.ok(scrollTop > 0, "Long Markdown scrolls inside the file preview")
    assert.deepEqual(await jsonTab.boundingBox(), tabsBeforeScroll, "File tabs stay in place while scrolling")
    await jsonTab.click()
    await preview.getByRole("tabpanel", { name: "summary.json" }).waitFor()
    await markdownTab.click()
    await markdown.waitFor()
    assert.equal(await content.evaluate(element => element.scrollTop), scrollTop, "Switching back keeps the document position")
    await longSection.evaluate(section => section.remove())
    await longSection.dispose()
    await preview.getByRole("button", { name: "并排预览", exact: true }).click()
    report.checks.push("Long Markdown scrolls with file tabs in view and keeps its position when switching files")
    if (process.env.OPENCODE_IDE_TEST_PDF_PATH) {
      const pdfPath = process.env.OPENCODE_IDE_TEST_PDF_PATH
      // Keep the TeX source open as it would be during editing.
      await command("File: Open File...", true)
      const sourcePicker = page.locator(".quick-input-widget")
      await sourcePicker.locator("input").fill(pdfPath.replace(/\.pdf$/i, ".tex"))
      await sourcePicker.locator(".monaco-list-row").filter({ hasText: "synctex-fixture.tex" }).click()
      const texTab = page.locator(".editor-group-container").getByRole("tab", { name: /synctex-fixture\.tex/ })
      await texTab.waitFor()
      await selectResult(pdfPath)
      await preview.getByRole("tab", { name: path.basename(pdfPath), exact: true }).waitFor()
      const pdfFrame = preview.locator("iframe.pdf")
      await pdfFrame.waitFor()
      const viewer = pdfFrame.contentFrame()
      const expectPdfPage = async number => {
        for (let attempt = 0; attempt < 60; attempt++) {
          if (await viewer.locator('#pageNumber').inputValue() === String(number)) return
          await page.waitForTimeout(100)
        }
        assert.fail(`PDF viewer did not jump to page ${number}`)
      }
      await viewer.locator('#viewer .page[data-page-number="1"] canvas').waitFor()
      assert.equal(await viewer.locator("#editorModeButtons").isVisible(), false, "LaTeX Workshop PDF must be read-only")
      assert.equal(await preview.getByRole("tabpanel", { name: "summary.json" }).locator("pre").isVisible(), true, "PDF and text can remain visible together")
      assert.equal(await page.locator(".editor-group-container").getByRole("tab", { name: path.basename(pdfPath), exact: true }).count(), 0)
      assert.equal(await texTab.getAttribute("aria-selected"), "true")
      assert.equal(await page.locator(".editor-group-container").count(), 1)
      await viewer.locator("#viewerContainer").hover({ position: { x: 50, y: 2 } })
      await viewer.locator("#viewsManagerToggleButton").click()
      await viewer.locator("#viewsManagerSelectorButton").click()
      await viewer.locator("#outlinesViewMenu").click()
      await viewer.locator("#outlinesView").getByText(/Second chapter/).click()
      await expectPdfPage(2)
      await viewer.locator("#viewsManagerToggleButton").click()
      if (process.env.OPENCODE_IDE_TEST_PDF_REBUILD === "1") {
        const pageNumber = viewer.locator("#pageNumber")
        const app = await pageNumber.evaluateHandle(() => window.PDFViewerApplication.pdfDocument)
        await promisify(execFile)("latexmk", ["-g", "-pdf", "-synctex=1", "-interaction=nonstopmode", "-halt-on-error", path.basename(pdfPath, ".pdf") + ".tex"], {
          cwd: path.dirname(pdfPath), timeout: 30000,
        })
        const deadline = Date.now() + 15000
        while (await pageNumber.evaluate((_, previous) => window.PDFViewerApplication.pdfDocument === previous, app)) {
          assert.ok(Date.now() < deadline, "Recompiling should automatically reload the PDF")
          await page.waitForTimeout(100)
        }
        await app.dispose()
        await expectPdfPage(2)
        await viewer.locator('#viewer .page[data-page-number="2"] .textLayer').getByText("Second page source for reverse SyncTeX.").waitFor()
        report.checks.push("Recompiling automatically reloads PDF and keeps page 2")
      }
      const oldFrame = await pdfFrame.elementHandle()
      await preview.getByRole("tabpanel", { name: path.basename(pdfPath) }).getByRole("button", { name: "刷新", exact: true }).click()
      await oldFrame.waitForElementState("hidden")
      await oldFrame.dispose()
      await expectPdfPage(2)
      report.checks.push("Manual PDF refresh keeps page 2")
      await viewer.locator('#viewer .page[data-page-number="2"] .textLayer').getByText("Second page source for reverse SyncTeX.").dblclick()
      await page.waitForFunction(() => /Ln 8\b/.test(document.querySelector('.statusbar')?.innerText ?? ""))
      assert.equal(await texTab.getAttribute("aria-selected"), "true")
      await page.keyboard.press("Control+g")
      const linePicker = page.locator(".quick-input-widget input")
      await linePicker.fill(":5")
      await linePicker.press("Enter")
      await page.waitForFunction(() => /Ln 5\b/.test(document.querySelector('.statusbar')?.innerText ?? ""))
      await preview.getByRole("button", { name: "标签预览" }).click()
      await preview.getByRole("tab", { name: "summary.json", exact: true }).click()
      await pdfFrame.waitFor({ state: "hidden" })
      await texTab.click()
      await command("LaTeX Workshop: SyncTeX from cursor")
      await pdfFrame.waitFor({ state: "visible" })
      await expectPdfPage(1)
      assert.equal(await page.locator(".editor-group-container").getByRole("tab", { name: path.basename(pdfPath), exact: true }).count(), 0)
      report.checks.push("LaTeX Workshop PDF, bookmarks and bidirectional SyncTeX remain inside FilePreview")
    }
    await preview.getByRole("button", { name: "返回聊天" }).click()
    await findFrame(".oc-composerInput")
    await assertChatLayout()
    report.checks.push("JSON, rendered Markdown and HTML are displayed in FilePreview without replacing source")
    if (process.env.OPENCODE_IDE_TEST_PREVIEW_HISTORY === "1") {
      const fixture = await mkdtemp(path.join(path.dirname(resultPath), "preview-history-"))
      const removed = path.join(fixture, "removed.txt")
      try {
        await writeFile(removed, "Temporary preview for the reload test")
        await selectResult(removed)
        await preview.getByRole("tabpanel", { name: "removed.txt", exact: true }).getByText("Temporary preview for the reload test").waitFor()
        const selected = preview.getByRole("tab", { name: "README.md", exact: true })
        await selected.click()
        await preview.getByRole("tab", { name: "README.md", exact: true, selected: true }).waitFor()
        const expected = (await preview.locator("#tabs").getByRole("tab").allTextContents()).filter(name => name !== "removed.txt")
        await rm(removed)
        await page.reload()
        await page.locator(".monaco-workbench").waitFor({ timeout: 60000 })
        await command("OpenCode IDE: Show FilePreview")
        const reopened = await findFrame('#tabs [role="tab"]:text-is("README.md")')
        await reopened.getByRole("tab", { name: "README.md", exact: true, selected: true }).waitFor()
        assert.deepEqual(await reopened.locator("#tabs").getByRole("tab").allTextContents(), expected)
        report.checks.push("FilePreview restores tabs and selection after reload and skips a deleted file")
      } finally {
        await rm(fixture, { recursive: true, force: true })
      }
    }
  }
  await writeFile(path.join(output, "phase2-browser.json"), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  await page.screenshot({ path: path.join(output, "phase2-failure.png") }).catch(() => {})
  await writeFile(path.join(output, "phase2-failure.txt"), `${String(error)}\n${await page.locator("body").innerText().catch(() => "")}\n${JSON.stringify([...errors, ...consoleErrors], null, 2)}`)
  throw error
} finally {
  await browser.close()
}
