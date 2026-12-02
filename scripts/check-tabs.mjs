import { chromium } from "playwright"
import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
if (!process.env.OPENCODE_IDE_URL || !process.env.OPENCODE_IDE_USERNAME || !process.env.OPENCODE_IDE_PASSWORD) throw new Error("Set OPENCODE_IDE_URL, OPENCODE_IDE_USERNAME and OPENCODE_IDE_PASSWORD for this browser test")
await mkdir("test-results", { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true, args: ["--no-sandbox"] })
const page = await browser.newPage({ viewport: { width: 1720, height: 1000 } })
try {
  await page.goto(process.env.OPENCODE_IDE_URL)
  await page.locator('[name="username"]').fill(process.env.OPENCODE_IDE_USERNAME)
  await page.locator('[name="password"]').fill(process.env.OPENCODE_IDE_PASSWORD)
  await page.getByRole("button", { name: "登录", exact: true }).click()
  await page.locator(".monaco-workbench").waitFor({ timeout: 60000 })
  await page.waitForTimeout(8000)
  assert.equal(await page.locator('[id="workbench.parts.activitybar"] [role="button"][aria-label="Accounts"]').count(), 0, "Accounts entry must be hidden")
  const sidebar = page.locator('[id="workbench.parts.auxiliarybar"]')
  const box = await sidebar.boundingBox()
  await page.mouse.move(box.x - 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(850, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  const labels = ["OpenCode", "Sessions", "Todo", "Subagents", "Modified Files", "FilePreview"]
  const previewTab = sidebar.getByRole("tab", { name: "FilePreview", exact: true })
  await previewTab.waitFor()
  assert.deepEqual((await sidebar.getByRole("tab").allTextContents()).map(text => text.trim()).filter(text => labels.includes(text)), labels)
  for (const label of labels.slice(0, -1)) {
    const tab = sidebar.locator('[role="tab"]').filter({ hasText: new RegExp(`^${label}$`) })
    await tab.click()
    assert.equal(await tab.getAttribute("aria-selected"), "true")
    await page.mouse.move(400, 300)
    await sidebar.getByRole('button', { name: /OpenCode: Quick New Session/ }).waitFor({ state: 'visible' })
    assert.equal(await previewTab.isVisible(), true, "FilePreview stays pinned when switching tabs")
  }
  assert.equal(await page.locator('[id="workbench.parts.editor"]').getByRole('button', { name: /OpenCode: Quick New Session/ }).count(), 0)
  await page.screenshot({ path: "test-results/tabs-initial.png" })
  const gear = page.locator('[id="workbench.parts.activitybar"] [aria-label="Manage"][role="button"]')
  await gear.click()
  await page.waitForTimeout(700)
  const menu = await page.locator('.context-view').innerText()
  assert.ok(menu.includes("Settings"))
  assert.ok(!/chat|copilot/i.test(menu), "Manage menu must not expose native Chat")
  await page.screenshot({ path: "test-results/tabs-menu.png" })
  await page.keyboard.press("Escape")
  await sidebar.locator('[role="tab"]').filter({ hasText: /^OpenCode$/ }).click()
  await page.mouse.move(400, 300)
  const settingsGear = sidebar.getByRole('button', { name: /OpenCode: Open Settings/ })
  await settingsGear.waitFor({ state: 'visible' })
  assert.equal(await settingsGear.evaluate(e => getComputedStyle(e).opacity), '1')
  await settingsGear.click()
  let frame
  for (let i=0;i<60;i++) {
    for (const f of page.frames()) if (await f.locator("#tab-model").count().catch(() => 0)) { frame = f; break }
    if (frame) break
    await page.waitForTimeout(500)
  }
  assert.ok(frame, "The five-tab OpenCode settings page renders")
  assert.deepEqual(await frame.getByRole("tab").allTextContents(), ["模型", "供应商", "智能体", "插件", "配置 JSON"])
  await frame.locator("#currentModel .layerEffective").waitFor()
  for (const id of ["modelScope", "providerScope", "agentDefaultScope", "agentScope", "pluginScope", "jsonScope"]) {
    assert.equal(await frame.locator(`#${id}`).inputValue(), "global", `${id} defaults to global`)
  }
  await frame.locator("#modelScope").selectOption("workspace")
  await frame.getByRole("tab", { name: "供应商", exact: true }).click()
  assert.equal(await frame.locator("#providerForm").isVisible(), false)
  await frame.getByRole("button", { name: "+ 新建供应商", exact: true }).click()
  assert.equal(await frame.locator("#customApiKey").inputValue(), "", "Existing API keys must never be returned to the form")
  await frame.getByRole("button", { name: "取消", exact: true }).click()
  if (process.env.OPENCODE_IDE_TEST_SETTINGS_DELETE === "1") {
    const fixture = frame.locator("#providerList button").filter({ hasText: "Settings Delete Fixture" })
    await fixture.click()
    await frame.locator("#editModels button").filter({ hasText: "fixture-model" }).click()
    const confirmDelete = async button => {
      await frame.getByRole("button", { name: button, exact: true }).click()
      await page.getByRole("button", { name: "删除", exact: true }).click()
    }
    await confirmDelete("删除模型")
    await frame.locator("#editModels button").filter({ hasText: "fixture-model" }).waitFor({ state: "detached" })
    await confirmDelete("删除供应商")
    await fixture.waitFor({ state: "detached" })
  }
  await frame.getByRole("tab", { name: "智能体", exact: true }).click()
  await frame.getByRole("heading", { name: "智能体模型", exact: true }).waitFor()
  await frame.getByRole("tab", { name: "插件", exact: true }).click()
  assert.equal(await frame.locator("#pluginScope").inputValue(), "global")
  await frame.getByRole("tab", { name: "配置 JSON", exact: true }).click()
  await frame.locator("#config").waitFor()
  const config = JSON.parse(await frame.locator("#config").textContent())
  assert.equal(typeof config, "object")
  if (process.env.OPENCODE_IDE_TEST_SETTINGS_DELETE === "1") assert.equal(config.provider?.["settings-delete-fixture"], undefined)
  assert.equal(await sidebar.locator('[role="tab"]').filter({ hasText: /^Settings$/ }).count(), 0)
  console.log("Passed: Accounts hidden, six sidebar tabs, FilePreview stays last, settings gear and five-tab settings page")
  await page.screenshot({ path: "test-results/tabs-settings.png" })
} catch (error) {
  await page.screenshot({ path: "test-results/tabs-failure.png" })
  console.log(await page.locator('[id="workbench.parts.auxiliarybar"]').innerText())
  throw error
} finally { await browser.close() }
