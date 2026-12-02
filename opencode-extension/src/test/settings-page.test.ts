import assert from "node:assert/strict"
import { test } from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { parse } from "jsonc-parser"
import * as vscode from "vscode"
import type { WorkspaceManager } from "../core/workspace"
import { OpenCodeSettingsProvider } from "../sidebar/settings-provider"

test("the five-tab settings page loads scope-specific, redacted data and saves to the selected scope", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "opencode-settings-page-"))
  const file = path.join(dir, "opencode.jsonc")
  const configHome = path.join(dir, "global")
  const configDir = path.join(configHome, "opencode")
  const sharedFile = path.join(configDir, "opencode.jsonc")
  const originalConfigHome = process.env.XDG_CONFIG_HOME
  const updates: unknown[] = []
  const credentials: unknown[] = []
  const messages: Array<{ type: string; payload?: { selectedModel?: { source: string }; workspaceConfig: { model: string }; providers: Array<{ id: string; models: Record<string, unknown> }> } }> = []
  const global = { model: "demo/base", small_model: "demo/base", provider: { demo: { models: { base: { name: "Base" } } } }, mcp: { service: { headers: { Authorization: "fixture-header" } } } }
  const runtime = { dir, workspaceId: "fixture", name: "Fixture", state: "ready", sdk: {
    global: { config: { get: async () => ({ data: global }), update: async ({ config }: { config: unknown }) => { updates.push(config) } } },
    config: { get: async () => ({ data: { ...global, model: "demo/local" } }), providers: async () => ({ data: { providers: [{ id: "demo", name: "Demo", models: { base: { id: "base" }, local: { id: "local" } }, key: "fixture-provider-key" }], default: { demo: "base" } } }) },
    provider: { auth: async () => ({ data: {} }) },
    auth: { set: async (request: unknown) => { credentials.push(request) } },
    app: { agents: async () => ({ data: [{ name: "build" }] }) },
  } }
  const restarted: string[] = []
  const manager = { list: () => [runtime], get: () => runtime, restart: async (id: string) => { restarted.push(id) } } as unknown as WorkspaceManager
  const originalCreate = vscode.window.createWebviewPanel
  const originalWarning = vscode.window.showWarningMessage
  let confirmDeletion = false
  const confirmations: string[] = []
  vscode.window.showWarningMessage = (async (message: string) => {
    confirmations.push(message)
    return confirmDeletion ? "删除" : undefined
  }) as typeof vscode.window.showWarningMessage
  let receive!: (message: unknown) => Promise<void>
  const webview = { html: "", options: {}, onDidReceiveMessage(handler: typeof receive) { receive = handler; return { dispose() {} } }, async postMessage(message: typeof messages[number]) { messages.push(message); return true } }
  vscode.window.createWebviewPanel = () => ({ webview, reveal() {}, dispose() {}, onDidDispose: () => ({ dispose() {} }) }) as unknown as vscode.WebviewPanel
  const provider = new OpenCodeSettingsProvider(manager)
  try {
    process.env.XDG_CONFIG_HOME = configHome
    await mkdir(configDir, { recursive: true })
    await writeFile(sharedFile, `// preserve global\n${JSON.stringify(global)}\n`)
    const olderGlobal = path.join(configDir, "config.json")
    await writeFile(olderGlobal, JSON.stringify({ provider: { demo: { models: { base: { name: "Old base" }, other: { name: "Other" } } } } }))
    await writeFile(file, '// keep this comment\n{"model":"demo/local","instructions":["README.md"],"small_model":"demo/base"}\n')
    await provider.open()
    const tabs = [...webview.html.matchAll(/id="tab-([^"]+)"[^>]*role="tab"/g)].map(match => match[1])
    assert.deepEqual(tabs, ["model", "providers", "agents", "plugins", "json"])
    for (const id of ["modelScope", "providerScope", "agentDefaultScope", "agentScope", "pluginScope", "jsonScope"]) {
      const options = webview.html.match(new RegExp(`<select id="${id}">([\\s\\S]*?)</select>`))?.[1] ?? ""
      assert.deepEqual([...options.matchAll(/value="([^"]+)"/g)].map(match => match[1]), ["global", "workspace"], id)
    }
    await receive({ type: "ready" })
    const payload = messages.find(message => message.type === "state")?.payload
    assert.equal(payload?.selectedModel?.source, "workspace")
    assert.equal(payload?.workspaceConfig.model, "demo/local")
    for (const secret of ["fixture-header", "fixture-provider-key"]) assert.ok(!JSON.stringify(messages).includes(secret))

    await receive({ type: "saveGraphical", scope: "workspace", mode: "general", smallModel: "" })
    await receive({ type: "saveGraphical", scope: "workspace", mode: "provider", providerID: "demo", providerName: "Demo", baseURL: "https://example.test/v1", apiKey: "fixture-auth", newProvider: true })
    await receive({ type: "saveGraphical", scope: "workspace", mode: "agent", agentName: "build", agentProviderID: "demo", agentModelID: "local", agentVariant: "" })
    const saved = await readFile(file, "utf8")
    assert.match(saved, /keep this comment/)
    assert.match(saved, /README\.md/)
    assert.doesNotMatch(saved, /small_model|fixture-auth|fixture-header/)
    const config = parse(saved)
    assert.equal(config.provider.demo.npm, "@ai-sdk/openai-compatible")
    assert.deepEqual(config.agent.build, { model: "demo/local" })
    assert.deepEqual(credentials, [{ providerID: "demo", auth: { type: "api", key: "fixture-auth" } }])

    await receive({ type: "saveGraphical", scope: "global", mode: "model", providerID: "demo", modelID: "local" })
    await receive({ type: "saveGraphical", scope: "global", mode: "general", smallModel: "" })
    await receive({ type: "installPlugins", scope: "global", plugins: ["fixture-plugin"] })
    assert.deepEqual(updates, [{ model: "demo/local" }, { small_model: null }, { plugin: ["fixture-plugin"] }])
    assert.deepEqual(restarted, ["fixture"])

    await receive({ type: "saveGraphical", scope: "workspace", mode: "provider", providerID: "__proto__", providerName: "Invalid", baseURL: "https://example.test" })
    await receive({ type: "saveGraphical", scope: "workspace", mode: "provider", providerID: "demo", providerName: "Invalid", baseURL: "file:///tmp/fixture" })
    assert.equal(messages.filter(message => message.type === "error").length, 2)
    assert.equal(await readFile(file, "utf8"), saved)

    await writeFile(file, '// preserve workspace\n{"model":"demo/local","small_model":"demo/other","provider":{"demo":{"models":{"local":{"name":"Local"},"other":{"name":"Other"}}}},"agent":{"build":{"model":"demo/local","variant":"high","description":"Keep me"}},"instructions":["README.md"]}\n')
    const deleteModel = { type: "deleteModel", scope: "workspace", providerID: "demo", modelID: "local" }
    const beforeDeletion = await readFile(file, "utf8")
    await receive(deleteModel)
    assert.equal(await readFile(file, "utf8"), beforeDeletion)
    confirmDeletion = true
    await receive(deleteModel)
    const content = await readFile(file, "utf8")
    assert.match(content, /preserve workspace/)
    assert.deepEqual(parse(content), {
      small_model: "demo/other", provider: { demo: { models: { other: { name: "Other" } } } },
      agent: { build: { description: "Keep me" } }, instructions: ["README.md"],
    })
    assert.equal(updates.length, 3, "deleting a workspace model does not patch global configuration")
    await receive({ type: "deleteModel", scope: "workspace", providerID: "demo", modelID: "base" })
    assert.equal(await readFile(file, "utf8"), content, "a model inherited from global cannot be deleted at workspace scope")

    await receive({ type: "deleteModel", scope: "global", providerID: "demo", modelID: "base" })
    assert.deepEqual(parse(await readFile(sharedFile, "utf8")), { provider: { demo: { models: {} } }, mcp: global.mcp })
    assert.deepEqual(parse(await readFile(olderGlobal, "utf8")), { provider: { demo: { models: { other: { name: "Other" } } } } })
    assert.equal(messages.at(-1)?.payload?.providers.find(p => p.id === "demo")?.models.base, undefined, "the running server's stale catalog does not restore a deleted model")
    await receive({ type: "deleteProvider", scope: "global", providerID: "demo" })
    const shared = await readFile(sharedFile, "utf8")
    assert.match(shared, /preserve global/)
    assert.deepEqual(parse(shared), { provider: {}, mcp: global.mcp })
    assert.deepEqual(parse(await readFile(olderGlobal, "utf8")), { provider: {} })
    assert.equal(updates.length, 3, "global deletion does not send null records to the API")
    assert.equal(await readFile(file, "utf8"), content, "deleting global configuration does not rewrite workspace overrides")
    await receive({ type: "deleteProvider", scope: "workspace", providerID: "demo" })
    assert.deepEqual(parse(await readFile(file, "utf8")), { provider: {}, agent: { build: { description: "Keep me" } }, instructions: ["README.md"] })
    assert.deepEqual(messages.at(-1)?.payload?.providers, [])
    assert.match(confirmations[0] ?? "", /当前工作区.*demo\/local/)
    assert.match(confirmations.at(-2) ?? "", /全局.*demo/)
    assert.equal(credentials.length, 1, "deletion does not change the credential store")
  } finally {
    provider.dispose()
    vscode.window.createWebviewPanel = originalCreate
    vscode.window.showWarningMessage = originalWarning
    if (originalConfigHome === undefined) delete process.env.XDG_CONFIG_HOME
    else process.env.XDG_CONFIG_HOME = originalConfigHome
    await rm(dir, { recursive: true, force: true })
  }
})
