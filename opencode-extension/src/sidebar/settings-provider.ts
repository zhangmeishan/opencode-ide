import * as vscode from "vscode"
import type { Client } from "../core/sdk"
import type { WorkspaceManager } from "../core/workspace"
import { editGlobalConfig, editWorkspaceConfig, readGlobalConfig, readWorkspaceConfig, type SettingEdit } from "./settings-config"
import { mergeSettingsProviders, modelReference, modelVariant, record, redactConfig, resolveSettingsModel, type OpenCodeConfig } from "./settings-models"
import { settingsHtml } from "./settings-page"

export class OpenCodeSettingsProvider implements vscode.Disposable {
  private panel?: vscode.WebviewPanel

  constructor(private readonly mgr: WorkspaceManager) {}

  async open() {
    if (this.panel) { this.panel.reveal(vscode.ViewColumn.Active); return }
    const ready = this.mgr.list().filter(runtime => runtime.state === "ready" && runtime.sdk)
    if (!ready.length) {
      await vscode.window.showInformationMessage("工作区 OpenCode 服务就绪后才能打开设置。")
      return
    }
    const selected = ready.length === 1 ? ready[0] : (await vscode.window.showQuickPick(ready.map(runtime => ({ label: runtime.name, description: runtime.dir, runtime })), { placeHolder: "选择要配置的工作区" }))?.runtime
    if (!selected || this.panel) return

    const panel = vscode.window.createWebviewPanel("opencode-ide-chat.settings", "OpenCode Settings", vscode.ViewColumn.Active, {
      enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [],
    })
    this.panel = panel
    const post = async (message: object) => { if (this.panel === panel) await panel.webview.postMessage(message) }
    const runtime = () => {
      const current = this.mgr.get(selected.workspaceId)
      if (!current?.sdk || current.state !== "ready") throw new Error("工作区 OpenCode 服务尚未就绪，请稍后重新载入。")
      return { dir: current.dir, sdk: current.sdk }
    }
    const removed: Array<{ sdk: Client; target: Deletion }> = []
    const load = async () => {
      const { sdk, dir } = runtime()
      const [shared, workspace, effective, catalog, agents] = await Promise.all([
        readGlobalConfig(), readWorkspaceConfig(dir), sdk.config.get({ directory: dir }),
        sdk.config.providers({ directory: dir }), sdk.app.agents({ directory: dir }),
      ])
      const defaults = catalog.data?.default ?? {}
      const pending = removed.filter(entry => entry.sdk === sdk).map(entry => entry.target)
      const visibleCatalog = (catalog.data?.providers ?? []).flatMap(provider => {
        const deletions = pending.filter(entry => entry.provider === provider.id)
        if (deletions.some(entry => !entry.model)) return []
        return [{ ...provider, models: Object.fromEntries(Object.entries(provider.models ?? {}).filter(([id]) => !deletions.some(entry => entry.model === id))) }]
      })
      const providers = mergeSettingsProviders(visibleCatalog, shared, workspace)
      const available = (provider: string, model: string) => providers.some(p => p.id === provider && Object.hasOwn(p.models, model))
      const visibleDefaults = Object.fromEntries(Object.entries(defaults).filter(([provider, model]) => available(provider, model)))
      const effectiveModel = modelReference(effective.data?.model)
      const selectedModel = resolveSettingsModel(workspace, shared, visibleDefaults, effectiveModel && available(effectiveModel.providerID, effectiveModel.modelID) ? effective.data?.model : undefined)
      const selectedVariant = selectedModel && (modelVariant(workspace, selectedModel.providerID, selectedModel.modelID) ?? modelVariant(shared, selectedModel.providerID, selectedModel.modelID))
      await post({ type: "state", payload: {
        globalConfig: redactConfig(shared), workspaceConfig: redactConfig(workspace),
        providers, defaults: visibleDefaults, selectedModel, selectedVariant,
        providerMeta: providerMeta(shared, workspace),
        agents: (agents.data ?? []).filter(agent => !agent.hidden).map(({ name, model, variant }) => ({ name, model, variant })),
      } })
    }
    let busy = false
    const subscription = panel.webview.onDidReceiveMessage(async (raw: unknown) => {
      const message = record(raw)
      if (message.type === "showOutput") {
        await vscode.commands.executeCommand("opencode-ide-chat.openOutput")
        return
      }
      if (busy) return
      busy = true
      try {
        if (message.type === "ready") { await load(); return }
        const { sdk, dir } = runtime()
        const scope = message.scope === "workspace" ? "workspace" : "global"
        if (message.type === "copyJson") {
          const config = scope === "workspace" ? await readWorkspaceConfig(dir) : await readGlobalConfig()
          await vscode.env.clipboard.writeText(JSON.stringify(redactConfig(config), null, 2))
          await post({ type: "copied" })
        } else if (message.type === "authorize") {
          await authorize(sdk, dir, identifier(message.providerID, "供应商 ID"))
          await load()
        } else if (message.type === "saveGraphical" || message.type === "installPlugins" || message.type === "deleteProvider" || message.type === "deleteModel") {
          const deletion = deletionTarget(message)
          const scopeName = scope === "workspace" ? "当前工作区" : "全局"
          if (deletion) {
            const label = deletion.model ? `模型「${deletion.provider}/${deletion.model}」` : `供应商「${deletion.provider}」及其模型`
            const choice = await vscode.window.showWarningMessage(
              `从${scopeName}配置中删除${label}？`,
              { modal: true, detail: "此范围内引用该供应商或模型的默认模型、小模型和智能体模型设置也会清除。" },
              "删除",
            )
            if (choice !== "删除") return
          }
          if (message.type === "installPlugins") await post({ type: "pluginProgress", message: "正在保存插件配置…" })
          await saveSettings(sdk, dir, scope, message)
          if (deletion) removed.push({ sdk, target: deletion })
          if (message.type === "installPlugins") {
            await post({ type: "pluginProgress", message: "配置已保存，正在重启 OpenCode…" })
            await this.mgr.restart(selected.workspaceId)
            runtime()
            await post({ type: "pluginProgress", status: "ready", message: "OpenCode 已重启。可在安装日志中查看插件加载结果。" })
          } else {
            await post({ type: "saved", providerID: message.mode === "provider" ? text(message.providerID) : undefined,
              message: deletion ? `已从${scopeName}配置删除${deletion.model ? "模型" : "供应商"}。` : undefined })
            if (deletion) await load()
            if (scope === "workspace" || deletion) {
              void vscode.window.showInformationMessage(`OpenCode ${scopeName}设置已保存。请在任务结束后重启服务以应用设置。`, "重启服务").then(async restart => {
                if (!restart) return
                try {
                  await this.mgr.restart(selected.workspaceId)
                  if (this.panel === panel) await load()
                } catch {
                  await post({ type: "error", message: "重启失败，请检查 OpenCode 服务后重试。" })
                }
              })
            }
            if (deletion) return
          }
          await load()
        } else if (message.type === "assistPlugin") {
          const agentName = text(message.agentName)
          const agents = await sdk.app.agents({ directory: dir })
          const agent = agents.data?.find(item => item.name === agentName && !item.hidden)
          if (!agent) throw new Error("请选择可用的智能体。")
          const model = message.agentProviderID && message.agentModelID ? {
            providerID: identifier(message.agentProviderID, "供应商 ID"), modelID: identifier(message.agentModelID, "模型 ID"),
          } : agent.model
          const plugins = pluginNames(message.plugins)
          if (!plugins.length) throw new Error("请先添加需要安装的插件。")
          const created = await sdk.session.create({ directory: dir, title: "OpenCode plugin setup assistance" })
          if (!created.data?.id) throw new Error("无法创建插件安装会话。")
          await post({ type: "agentProgress", message: `正在请求 ${agent.name} 协助安装插件…` })
          const result = await sdk.session.prompt({
            sessionID: created.data.id, directory: dir, agent: agent.name, model, variant: text(message.agentVariant) || undefined,
            parts: [{ type: "text", text: `Install and configure these OpenCode plugins in the current workspace: ${JSON.stringify(plugins)}. Report progress and errors clearly.` }],
          })
          const reply = result.data?.parts.flatMap(part => part.type === "text" ? [part.text] : []).join("\n")
          await post({ type: "agentResult", message: reply || "智能体未返回文本。" })
        }
      } catch (error) {
        // SDK errors can contain unsanitized config, auth material or request bodies.
        await post({ type: "error", message: error instanceof SettingsError ? error.message : "操作未完成，请检查 OpenCode 服务、配置格式和权限，然后重试。" })
      } finally {
        busy = false
      }
    })
    panel.onDidDispose(() => { subscription.dispose(); if (this.panel === panel) this.panel = undefined })
    panel.webview.html = settingsHtml()
  }

  dispose() { this.panel?.dispose() }
}

class SettingsError extends Error {}

const text = (value: unknown) => typeof value === "string" ? value.trim() : ""

function identifier(value: unknown, label: string) {
  const id = text(value)
  if (!id || /\s/.test(id) || ["__proto__", "constructor", "prototype"].includes(id)) throw new SettingsError(`${label}无效。`)
  return id
}

function providerMeta(...configs: OpenCodeConfig[]) {
  const meta = new Map<string, { name?: string; baseURL?: string; hasApiKey?: boolean }>()
  for (const config of configs) for (const [id, raw] of Object.entries(record(config.provider))) {
    const provider = record(raw)
    const options = record(provider.options)
    const baseURL = text(options.baseURL)
    const current = meta.get(id)
    meta.set(id, {
      name: text(provider.name) || current?.name,
      baseURL: baseURL && validBaseURL(baseURL) ? baseURL : current?.baseURL,
      hasApiKey: !!options.apiKey || current?.hasApiKey,
    })
  }
  return Object.fromEntries(meta)
}

function validBaseURL(value: string) {
  try {
    const url = new URL(value)
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash
  } catch { return false }
}

function pluginNames(value: unknown) {
  if (!Array.isArray(value)) throw new SettingsError("插件列表无效。")
  return [...new Set(value.map(entry => identifier(entry, "插件名称")))]
}

function deletionTarget(message: OpenCodeConfig) {
  if (message.type !== "deleteProvider" && message.type !== "deleteModel") return
  const provider = identifier(message.providerID, "供应商 ID")
  if (!/^[\w-]+$/.test(provider)) throw new SettingsError("供应商 ID 无效。")
  const model = message.type === "deleteModel" ? identifier(message.modelID, "模型 ID") : undefined
  return { provider, model }
}

type Deletion = NonNullable<ReturnType<typeof deletionTarget>>

function requireDeletionTarget(config: OpenCodeConfig, { provider, model }: Deletion) {
  const providers = record(config.provider)
  if (!Object.hasOwn(providers, provider) || (model && !Object.hasOwn(record(record(providers[provider]).models), model))) {
    throw new SettingsError("所选配置范围中没有这项定义。")
  }
}

function deletionEdits(config: OpenCodeConfig, { provider, model }: Deletion): SettingEdit[] {
  const edits: SettingEdit[] = [{ keys: model ? ["provider", provider, "models", model] : ["provider", provider], value: undefined }]
  const matches = (value: unknown) => {
    const ref = modelReference(value)
    return ref?.providerID === provider && (!model || ref.modelID === model)
  }
  for (const field of ["model", "small_model"]) {
    if (matches(config[field])) edits.push({ keys: [field], value: undefined })
  }
  for (const [id, agent] of Object.entries(record(config.agent))) {
    if (!matches(record(agent).model)) continue
    edits.push({ keys: ["agent", id, "model"], value: undefined })
    if (Object.hasOwn(record(agent), "variant")) edits.push({ keys: ["agent", id, "variant"], value: undefined })
  }
  return edits
}

function buildEdits(config: OpenCodeConfig, message: OpenCodeConfig): SettingEdit[] {
  const deletion = deletionTarget(message)
  if (deletion) {
    requireDeletionTarget(config, deletion)
    return deletionEdits(config, deletion)
  }
  const edits: SettingEdit[] = []
  const set = (keys: string[], value: unknown) => edits.push({ keys, value })
  if (message.type === "installPlugins") {
    const existing = Array.isArray(config.plugin) ? config.plugin : []
    set(["plugin"], pluginNames(message.plugins).map(name => existing.find(entry => Array.isArray(entry) && entry[0] === name) ?? name))
  } else if (message.mode === "general") {
    if (typeof message.defaultAgent === "string") set(["default_agent"], text(message.defaultAgent) || undefined)
    if (typeof message.smallModel === "string") {
      const value = text(message.smallModel)
      if (value && (!modelReference(value) || /\s/.test(value))) throw new SettingsError("小模型格式应为 provider/model-id。")
      set(["small_model"], value || undefined)
    }
  } else if (message.mode === "agent") {
    const name = identifier(message.agentName, "智能体名称")
    const provider = identifier(message.agentProviderID, "供应商 ID")
    const model = identifier(message.agentModelID, "模型 ID")
    set(["agent", name, "model"], `${provider}/${model}`)
    set(["agent", name, "variant"], text(message.agentVariant) || undefined)
  } else {
    const id = identifier(message.providerID, "供应商 ID")
    if (!/^[\w-]+$/.test(id)) throw new SettingsError("供应商 ID 无效。")
    const provider = record(record(config.provider)[id])
    if (message.mode === "provider") {
      const name = text(message.providerName)
      const baseURL = text(message.baseURL)
      if (!name || (baseURL && !validBaseURL(baseURL))) throw new SettingsError("请输入名称和有效的 HTTP/HTTPS API Base URL（不含凭据、查询参数或片段）。")
      if (!baseURL && !Object.hasOwn(record(config.provider), id) && message.newProvider === true) throw new SettingsError("新供应商需要填写 API Base URL。")
      set(["provider", id, "name"], name)
      if (baseURL) {
        if (!provider.npm && message.newProvider === true) set(["provider", id, "npm"], "@ai-sdk/openai-compatible")
        set(["provider", id, "options", "baseURL"], baseURL)
      }
    } else {
      const model = identifier(message.modelID, "模型 ID")
      const keys = ["provider", id, "models", model]
      if (message.mode === "model") {
        set(["model"], `${id}/${model}`)
        if (message.variant !== undefined) set([...keys, "options", "variant"], text(message.variant) || undefined)
      } else if (message.mode === "modelDef") {
        set([...keys, "name"], text(message.modelName) || model)
        for (const [field, length] of [["context", message.contextLength], ["output", message.outputLength]] as const) {
          if (typeof length === "number" && Number.isSafeInteger(length) && length > 0) set([...keys, "limit", field], length)
        }
        if (Array.isArray(message.variants)) {
          const existing = record(record(record(provider.models)[model]).variants)
          const variants = new Set(message.variants.map(value => identifier(value, "模型变体")))
          for (const variant of Object.keys(existing)) {
            if (!variants.has(variant)) set([...keys, "variants", variant], undefined)
          }
          for (const variant of variants) {
            if (!Object.hasOwn(existing, variant)) set([...keys, "variants", variant], {})
          }
        }
      }
    }
  }
  if (!edits.length) throw new SettingsError("没有可保存的设置。")
  return edits
}

async function saveSettings(sdk: Client, dir: string, scope: "global" | "workspace", message: OpenCodeConfig) {
  const deletion = deletionTarget(message)
  if (scope === "global" && deletion) {
    await editGlobalConfig(config => deletionEdits(config, deletion), config => requireDeletionTarget(config, deletion))
    return
  }
  if (scope === "workspace") {
    await editWorkspaceConfig(dir, current => buildEdits(current, message))
  } else {
    const current = await readGlobalConfig()
    const patch: OpenCodeConfig = Object.create(null)
    for (const { keys, value } of buildEdits(current, message)) {
      let target = patch
      for (const key of keys.slice(0, -1)) {
        const next = Object.hasOwn(target, key) ? record(target[key]) : Object.create(null) as OpenCodeConfig
        target[key] = next
        target = next
      }
      // OpenCode's global PATCH endpoint uses null to delete a field.
      target[keys[keys.length - 1]!] = value ?? null
    }
    await sdk.global.config.update({ config: patch })
  }
  const apiKey = text(message.apiKey)
  if (message.mode === "provider" && apiKey) {
    await sdk.auth.set({ providerID: identifier(message.providerID, "供应商 ID"), auth: { type: "api", key: apiKey } })
  }
}

async function authorize(sdk: Client, dir: string, providerID: string) {
  const methods = (await sdk.provider.auth({ directory: dir })).data?.[providerID] ?? []
  const method = methods.findIndex(item => item.type === "oauth")
  if (method < 0) {
    await vscode.commands.executeCommand("opencode-ide-chat.openProviderDocs")
    return
  }
  const request = { providerID, directory: dir, method }
  const result = (await sdk.provider.oauth.authorize(request)).data
  if (!result?.url) throw new SettingsError("供应商未提供授权地址。")
  const url = vscode.Uri.parse(result.url)
  if (url.scheme !== "https" && url.scheme !== "http") throw new SettingsError("供应商授权地址无效。")
  await vscode.env.openExternal(url)
  if (result.method === "code") {
    const code = await vscode.window.showInputBox({ prompt: result.instructions || "输入供应商提供的授权码", password: true, ignoreFocusOut: true })
    if (!code) return
    await sdk.provider.oauth.callback({ ...request, code })
  } else {
    await sdk.provider.oauth.callback(request)
  }
}
