import assert from "node:assert/strict"
import { test } from "node:test"
import { readFile } from "node:fs/promises"
import { shouldInitialize } from "../src/layout-policy.cjs"

test("layout initializes once without overriding restored workspace geometry", () => {
  assert.equal(shouldInitialize(true, undefined), true)
  assert.equal(shouldInitialize(true, 3), false)
  assert.equal(shouldInitialize(true, 2), true)
  assert.equal(shouldInitialize(false, undefined), false)
})

test("results are contributed as a webview in the secondary sidebar", async () => {
  const { contributes } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"))
  const container = contributes.viewsContainers.secondarySidebar.find(item => item.id === "opencode-ide-results")
  assert.ok(container)
  assert.equal(contributes.views[container.id].find(view => view.id === "opencode-ide.resultsView")?.type, "webview")
})
