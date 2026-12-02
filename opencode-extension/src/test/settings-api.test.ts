import assert from "node:assert/strict"
import { test } from "node:test"
import { mkdtemp, writeFile, readFile, rm, mkdir } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { spawn } from "node:child_process"
import { client } from "../core/sdk"
import { freeport, health } from "../core/server"
import { editGlobalConfig, editWorkspaceConfig, readGlobalConfig } from "../sidebar/settings-config"
import { record } from "../sidebar/settings-models"

test("saved workspace settings load through the real OpenCode API and preserve unrelated fields", { skip: !process.env.SETTINGS_TEST_OPENCODE }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "ide-settings-test-"))
  const workspace = path.join(root, "workspace")
  await mkdir(workspace)
  await writeFile(path.join(workspace, "opencode.json"), JSON.stringify({ $schema: "https://opencode.ai/config.json", instructions: ["keep-me.md"], provider: { fixture: { name: "Keep me", options: { timeout: 12345 } } } }))
  await editWorkspaceConfig(workspace, () => [
    { keys: ["model"], value: "fixture/test-model" },
    { keys: ["default_agent"], value: "build" },
    { keys: ["provider", "fixture", "npm"], value: "@ai-sdk/openai-compatible" },
    { keys: ["provider", "fixture", "options", "baseURL"], value: "https://models.example/v1" },
    { keys: ["provider", "fixture", "models", "test-model", "name"], value: "Test Model" },
  ])
  const port = await freeport()
  const env: NodeJS.ProcessEnv = { ...process.env, XDG_CONFIG_HOME: path.join(root, "config"), XDG_DATA_HOME: path.join(root, "data"), XDG_CACHE_HOME: path.join(root, "cache"), OPENCODE_DISABLE_DEFAULT_PLUGINS: "1" }
  delete env.OPENCODE_CONFIG
  delete env.OPENCODE_CONFIG_CONTENT
  delete env.OPENCODE_CONFIG_DIR
  const child = spawn(process.env.SETTINGS_TEST_OPENCODE!, ["serve", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: workspace, env, stdio: "ignore" })
  try {
    await health(`http://127.0.0.1:${port}`, 1000, 30)
    const sdk = await client(`http://127.0.0.1:${port}`, workspace)
    const result = await sdk.config.get({ directory: workspace })
    assert.equal(result.data?.model, "fixture/test-model")
    await sdk.global.config.update({ config: { small_model: "fixture/test-model" } })
    assert.equal((await sdk.global.config.get()).data?.small_model, "fixture/test-model")
    // The merge-patch endpoint accepts null to remove a setting, although the SDK type describes the final config.
    const clear = await fetch(`http://127.0.0.1:${port}/global/config`, {
      method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ small_model: null }),
    })
    assert.ok(clear.ok)
    assert.equal((await sdk.global.config.get()).data?.small_model, undefined)
    await sdk.global.config.update({ config: { provider: { fixture: { name: "Global Fixture", models: { remove: { name: "Remove" }, keep: { name: "Keep" } } } } } })
    const originalConfigHome = process.env.XDG_CONFIG_HOME
    try {
      process.env.XDG_CONFIG_HOME = env.XDG_CONFIG_HOME
      await editGlobalConfig(() => [{ keys: ["provider", "fixture", "models", "remove"], value: undefined }])
      const models = record(record(record((await readGlobalConfig()).provider).fixture).models)
      assert.ok(!Object.hasOwn(models, "remove"))
      assert.equal(record(models.keep).name, "Keep")
      await editGlobalConfig(() => [{ keys: ["provider", "fixture"], value: undefined }])
      assert.ok(!Object.hasOwn(record((await readGlobalConfig()).provider), "fixture"))
    } finally {
      if (originalConfigHome === undefined) delete process.env.XDG_CONFIG_HOME
      else process.env.XDG_CONFIG_HOME = originalConfigHome
    }
    const saved = JSON.parse(await readFile(path.join(workspace, "opencode.json"), "utf8"))
    assert.equal(saved.model, "fixture/test-model")
    assert.deepEqual(saved.instructions, ["keep-me.md"])
    assert.equal(saved.provider.fixture.name, "Keep me")
    assert.equal(saved.provider.fixture.options.timeout, 12345)
    assert.equal(saved.provider.fixture.options.baseURL, "https://models.example/v1")
  } finally {
    child.kill()
    await new Promise<void>(resolve => child.once("exit", () => resolve()))
    await rm(root, { recursive: true, force: true })
  }
})
