import { randomBytes } from "node:crypto"

// UI adapted from opencode-enhanced-ui's core/open-code-settings.ts (MIT).
export function settingsHtml() {
  const nonce = randomBytes(16).toString("hex")
  const scope = (id: string) => `<select id="${id}"><option value="global">全局</option><option value="workspace">当前工作区</option></select>`
  const field = (id: string, label: string, control = `<select id="${id}"></select>`) => `<div class="field"><label for="${id}">${label}</label>${control}</div>`
  const input = (id: string, label: string, attrs = "") => field(id, label, `<input id="${id}" ${attrs}>`)
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'"><title>OpenCode 设置</title>
<style nonce="${nonce}">
:root{color-scheme:light dark}*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;font-family:var(--vscode-font-family);font-size:13px;line-height:1.6;color:var(--vscode-foreground);background:var(--vscode-editor-background)}
header{padding:20px 26px 12px}h1{margin:0 0 4px;font-size:20px;font-weight:600}.sub{margin:0;font-size:12px;color:var(--vscode-descriptionForeground)}
nav{display:flex;gap:2px;padding:0 26px;overflow-x:auto;border-bottom:1px solid var(--vscode-panel-border);position:sticky;top:0;z-index:2;background:var(--vscode-editor-background)}
.tab{font:inherit;color:var(--vscode-descriptionForeground);background:transparent;border:0;border-bottom:2px solid transparent;padding:10px 14px;cursor:pointer;white-space:nowrap}
.tab:hover{color:var(--vscode-foreground);background:var(--vscode-toolbar-hoverBackground)}.tab[aria-selected=true]{color:var(--vscode-foreground);border-bottom-color:var(--vscode-focusBorder);font-weight:600}
main{padding:20px 26px 80px;max-width:1080px}.card{margin-bottom:14px;padding:16px 18px;border:1px solid var(--vscode-widget-border,var(--vscode-panel-border));border-radius:6px;background:var(--vscode-editorWidget-background)}
.card h2{margin:0 0 10px;font-size:14px;font-weight:600}h3{margin:0;font-size:13px;font-weight:600}.hint{margin:0 0 12px;font-size:12px;color:var(--vscode-descriptionForeground)}
.tag{margin-left:6px;padding:1px 7px;border-radius:9px;font-size:11px;font-weight:500;vertical-align:middle;background:var(--vscode-badge-background);color:var(--vscode-badge-foreground)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:12px}.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:12px;max-width:560px}
.field{display:grid;gap:5px;margin-bottom:10px}.field label{font-size:12px;color:var(--vscode-descriptionForeground)}
select,input{width:100%;padding:6px 8px;font:inherit;color:var(--vscode-input-foreground,var(--vscode-foreground));background:var(--vscode-input-background);border:1px solid var(--vscode-input-border,var(--vscode-panel-border));border-radius:3px}
select:focus,input:focus{outline:1px solid var(--vscode-focusBorder);outline-offset:-1px;border-color:var(--vscode-focusBorder)}select:disabled,input:disabled{opacity:.55;cursor:not-allowed}
button{padding:6px 12px;font:inherit;color:var(--vscode-button-secondaryForeground);background:var(--vscode-button-secondaryBackground);border:1px solid transparent;border-radius:3px;cursor:pointer}
button:hover{background:var(--vscode-button-secondaryHoverBackground)}button.primary{color:var(--vscode-button-foreground);background:var(--vscode-button-background)}button.primary:hover{background:var(--vscode-button-hoverBackground)}
button.link{padding:6px 4px;color:var(--vscode-textLink-foreground);background:transparent}button.link:hover{color:var(--vscode-textLink-activeForeground);text-decoration:underline;background:transparent}button:disabled{opacity:.5;cursor:default}
button.danger{color:var(--vscode-errorForeground)}.detailHead .actions{margin-top:0;justify-content:flex-end}
.actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}.actions select{width:auto;min-width:120px}.inline{font-size:12px;color:var(--vscode-descriptionForeground)}
.toolbar{display:flex;gap:8px;align-items:center;margin-bottom:12px}.toolbar select{width:auto;min-width:140px}.split{display:grid;grid-template-columns:minmax(190px,250px) minmax(0,1fr);gap:14px;align-items:start}
@media(max-width:620px){.split{grid-template-columns:1fr}}
.items{display:flex;flex-direction:column;gap:4px;margin:8px 0}.item{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:7px 10px;text-align:left;color:var(--vscode-foreground);background:transparent;border:1px solid transparent;border-radius:4px}
button.item:hover{background:var(--vscode-list-hoverBackground)}.itemActive{color:var(--vscode-list-activeSelectionForeground);background:var(--vscode-list-activeSelectionBackground);border-color:var(--vscode-focusBorder)}.itemTitle{font-weight:600;overflow-wrap:anywhere}.itemMeta{font-size:11px;color:var(--vscode-descriptionForeground)}.itemActive .itemMeta{color:inherit;opacity:.8}
.empty{margin:8px 0;font-size:12px;color:var(--vscode-descriptionForeground)}.detailHead{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:10px}.detailHead h2{margin:0 0 2px}
.modelsHead{display:flex;justify-content:space-between;gap:12px;align-items:center;margin:16px 0 4px;padding-top:12px;border-top:1px solid var(--vscode-panel-border)}.form{margin-top:12px;padding:14px;border:1px solid var(--vscode-panel-border);border-radius:4px;background:var(--vscode-editor-background)}.wide{width:100%;margin-top:8px}
.layers{display:grid}.layer{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid var(--vscode-panel-border)}.layer:last-child{border-bottom:0}.layerLabel{color:var(--vscode-descriptionForeground)}.layerValue{font-family:var(--vscode-editor-font-family,monospace);overflow-wrap:anywhere}.layerActive .layerValue{color:var(--vscode-testing-iconPassed,#3fb950);font-weight:600}.layerEffective{margin-top:4px;padding-top:9px;border-top:1px solid var(--vscode-panel-border);font-weight:600}.layerEffective .layerValue{font-size:14px}
.result,.json{margin:12px 0 0;padding:12px 14px;max-height:360px;overflow:auto;font-family:var(--vscode-editor-font-family,monospace);font-size:12px;white-space:pre-wrap;word-break:break-word;border:1px solid var(--vscode-panel-border);border-radius:4px;background:var(--vscode-textCodeBlock-background)}.json{max-height:60vh}
#status{position:fixed;left:0;right:0;bottom:0;padding:8px 26px;font-size:12px;color:var(--vscode-statusBar-foreground,var(--vscode-foreground));background:var(--vscode-statusBar-background,var(--vscode-editorWidget-background));border-top:1px solid var(--vscode-panel-border)}#status:empty{display:none}
</style></head><body>
<header><h1>OpenCode 设置</h1><p class="sub">所有修改通过界面完成，配置 JSON 只读用于核对。</p></header>
<nav role="tablist"><button id="tab-model" class="tab" role="tab">模型</button><button id="tab-providers" class="tab" role="tab">供应商</button><button id="tab-agents" class="tab" role="tab">智能体</button><button id="tab-plugins" class="tab" role="tab">插件</button><button id="tab-json" class="tab" role="tab">配置 JSON</button></nav>
<main>
<section id="pane-model" role="tabpanel">
<div class="card"><h2>当前生效模型</h2><div id="currentModel" class="layers"></div></div>
<div class="card"><h2>默认模型</h2><p class="hint">全局设置会被当前工作区的设置覆盖。</p>${field("modelScope", "保存到", scope("modelScope"))}<div class="grid">${field("provider", "供应商")}${field("model", "模型")}${field("modelVariant", "变体")}</div><div class="actions"><button id="saveModel" class="primary">保存默认模型</button><button id="reload">重新载入</button></div></div>
<div class="card"><h2>小模型<span class="tag">可选</span></h2><p class="hint">用于生成标题等轻量任务，留空表示不设置。</p><div class="grid2">${field("smallModel", "模型")}</div><div class="actions"><button id="saveSmallModel">保存小模型</button></div></div>
</section>
<section id="pane-providers" role="tabpanel" hidden>
<div class="toolbar"><label class="inline" for="providerScope">配置范围</label>${scope("providerScope")}</div><div class="split">
<aside class="card"><h2>供应商</h2><div id="providerList" class="items"></div><button id="newProvider" class="wide">+ 新建供应商</button></aside>
<div class="card"><div class="detailHead"><div><h2 id="providerTitle">未选择供应商</h2><p id="providerSource" class="hint"></p></div><div class="actions"><button id="editProviderButton" hidden>编辑供应商</button><button id="deleteProvider" class="danger" hidden>删除供应商</button></div></div>
<form id="providerForm" class="form" hidden><div class="grid">${input("customProviderId", "供应商 ID", 'placeholder="my-provider"')}${input("customProviderName", "名称", 'placeholder="My Provider"')}${input("baseURL", "API Base URL", 'placeholder="https://api.example.com/v1"')}${input("customApiKey", "API Key", 'type="password" autocomplete="new-password"')}</div><div class="actions"><button id="saveProvider" type="button" class="primary">保存供应商</button><button id="authorize" type="button">OAuth 登录</button><button id="cancelProvider" type="button" class="link">取消</button></div></form>
<div class="modelsHead"><h3>模型<span id="modelCount" class="tag"></span></h3><button id="newModel">+ 添加模型</button></div><div id="editModels" class="items"></div>
<form id="modelForm" class="form" hidden><div class="grid">${input("customModelId", "模型 ID", 'placeholder="model-name"')}${input("customModelName", "显示名称", 'placeholder="My Model"')}${input("contextLength", "上下文长度", 'type="number" min="1" placeholder="128000"')}${input("outputLength", "最大输出 tokens", 'type="number" min="1" placeholder="8192"')}${input("customVariants", "变体（逗号分隔）", 'placeholder="low, middle, high"')}</div><div class="actions"><button id="saveModelDef" type="button" class="primary">保存模型</button><button id="useModelDef" type="button">设为默认模型</button><button id="deleteModel" type="button" class="danger" hidden>删除模型</button><button id="cancelModel" type="button" class="link">取消</button></div></form>
</div></div></section>
<section id="pane-agents" role="tabpanel" hidden>
<div class="card"><h2>默认智能体</h2><p class="hint">新会话默认使用的 agent。</p><div class="grid2">${input("defaultAgent", "Agent 名称", 'placeholder="build"')}</div><div class="actions">${scope("agentDefaultScope")}<button id="saveAgentDefault" class="primary">保存默认智能体</button></div></div>
<div class="card"><h2>智能体模型</h2><div class="grid">${field("setupAgent", "Agent")}${field("agentModel", "模型")}${field("agentVariant", "变体")}</div><div class="actions">${scope("agentScope")}<button id="saveAgent" class="primary">保存智能体模型</button></div></div>
</section>
<section id="pane-plugins" role="tabpanel" hidden>
<div class="card"><h2>插件</h2><p class="hint">默认安装到全局配置，所有工作区可用。只有显式选择“当前工作区”时才写入本项目。</p><div class="actions"><input id="pluginInput" placeholder="npm 包名或插件名"><button id="addPlugin">添加</button></div><div id="pluginList" class="items"></div><div class="actions"><label class="inline" for="pluginScope">安装到</label>${scope("pluginScope")}<button id="installPlugins" class="primary">保存并重启 OpenCode</button><button id="showOutput">查看安装日志</button></div></div>
<div class="card"><h2>让智能体协助安装</h2><p class="hint">由 agent 调用工具完成插件安装与配置。</p><div class="grid">${field("pluginAgent", "Agent")}${field("pluginAgentModel", "模型")}${field("pluginAgentVariant", "变体")}</div><div class="actions"><button id="assistPlugin">让智能体安装</button></div><pre id="agentResult" class="result" hidden></pre></div>
</section>
<section id="pane-json" role="tabpanel" hidden><div class="card"><div class="detailHead"><div><h2>配置 JSON</h2><p class="hint">只读快照。外部修改配置后点刷新。</p></div><div class="actions">${scope("jsonScope")}<button id="refreshJson">刷新</button><button id="copyJson">复制</button></div></div><pre id="config" class="json" aria-label="OpenCode JSON configuration"></pre></div></section>
</main><div id="status" role="status"></div>
<script nonce="${nonce}">
(${settingsScript.toString()})()
</script></body></html>`
}

// Serialized into the webview. Keep this function self-contained.
function settingsScript() {
  const vscode = acquireSettingsApi()
  function acquireSettingsApi() { return (globalThis as unknown as { acquireVsCodeApi(): { postMessage(message: unknown): void } }).acquireVsCodeApi() }
  const el = (id: string) => document.getElementById(id)!
  const select = (id: string) => el(id) as HTMLSelectElement
  const input = (id: string) => el(id) as HTMLInputElement
  const value = (id: string) => (el(id) as HTMLInputElement | HTMLSelectElement).value
  type Model = { id: string; name?: string; variants?: Record<string, unknown>; limit?: { context?: number; output?: number } }
  type Ref = { providerID: string; modelID: string }
  type Provider = { id: string; name?: string; source?: string; models: Record<string, Model> }
  type Config = { model?: string; small_model?: string; default_agent?: string; plugin?: unknown[]; provider?: Record<string, { models?: Record<string, { options?: { variant?: string } }> }> }
  type PageState = {
    globalConfig: Config; workspaceConfig: Config; providers: Provider[]; defaults: Record<string, string>;
    providerMeta: Record<string, { name?: string; baseURL?: string; hasApiKey?: boolean }>;
    agents: { name: string; model?: Ref; variant?: string }[];
    selectedModel?: Ref & { source: string }; selectedVariant?: string;
  }
  const panes = ["model", "providers", "agents", "plugins", "json"]
  let data: PageState | undefined
  let selectedProvider = ""
  let plugins: string[] = []
  let pluginsDirty = false
  const send = (type: string, extra = {}) => vscode.postMessage({ type, ...extra })
  const status = (text: string) => { el("status").textContent = text }
  const configFor = (scope: string) => (scope === "global" ? data?.globalConfig : data?.workspaceConfig) ?? {}
  const scopedProviders = () => configFor(value("providerScope")).provider ?? {}
  const modelsOf = (id: string) => Object.values(data?.providers.find(p => p.id === id)?.models ?? {})
  const variantsOf = (id: string, model: string) => Object.keys(modelsOf(id).find(m => m.id === model)?.variants ?? {})
  const ref = (modelRef?: string) => {
    const i = modelRef?.indexOf("/") ?? -1
    return modelRef && i > 0 && i < modelRef.length - 1 ? { providerID: modelRef.slice(0, i), modelID: modelRef.slice(i + 1) } : undefined
  }
  const refParts = (id: string) => {
    const parsed = ref(value(id))
    return { agentProviderID: parsed?.providerID, agentModelID: parsed?.modelID }
  }
  function showTab(name: string) {
    for (const id of panes) {
      el("tab-" + id).setAttribute("aria-selected", String(id === name))
      el("pane-" + id).hidden = id !== name
    }
  }
  function fill(id: string, options: [string, string][], preferred?: string) {
    const control = select(id)
    control.replaceChildren(...options.map(([key, label]) => new Option(label, key)))
    if (preferred && !options.some(([key]) => key === preferred)) control.append(new Option(preferred, preferred))
    if (preferred) control.value = preferred
  }
  const modelOptions = (id: string): [string, string][] => modelsOf(id).map(m => [m.id, (m.name || m.id) + " · " + m.id + (data?.defaults[id] === m.id ? " · 供应商默认" : "")])
  const allModels = (): [string, string][] => (data?.providers ?? []).flatMap(p => Object.values(p.models).map(m => [p.id + "/" + m.id, (p.name || p.id) + " · " + (m.name || m.id)] as [string, string]))
  function renderCurrentModel() {
    const selected = data?.selectedModel
    const row = (label: string, text: string, active = false, effective = false) => {
      const line = document.createElement("div")
      line.className = "layer" + (active ? " layerActive" : "") + (effective ? " layerEffective" : "")
      const key = document.createElement("span")
      key.className = "layerLabel"
      key.textContent = label
      const item = document.createElement("span")
      item.className = "layerValue"
      item.textContent = text
      line.append(key, item)
      return line
    }
    const model = selected ? selected.providerID + "/" + selected.modelID : "尚未配置模型"
    el("currentModel").replaceChildren(
      row("全局配置", configFor("global").model || "未设置", selected?.source === "global"),
      row("工作区配置", configFor("workspace").model || "未设置", selected?.source === "workspace"),
      row("供应商默认", selected?.source === "opencode-default" ? model : "无", selected?.source === "opencode-default"),
      row("生效模型", model + (data?.selectedVariant ? " · 变体 " + data.selectedVariant : ""), false, true),
    )
  }
  function updateVariants() {
    const p = value("provider"), m = value("model")
    const configured = (cfg: Config) => cfg.provider?.[p]?.models?.[m]?.options?.variant
    const scope = value("modelScope")
    fill("modelVariant", [["", "(默认)"], ...variantsOf(p, m).map(v => [v, v] as [string, string])], configured(configFor(scope)) ?? (scope === "workspace" ? configured(configFor("global")) : undefined))
  }
  function renderModel() {
    const cfg = configFor(value("modelScope"))
    const selected = ref(cfg.model) ?? data?.selectedModel
    fill("provider", (data?.providers ?? []).map(p => [p.id, (p.name || p.id) + " (" + p.id + ")"]), selected?.providerID)
    fill("model", modelOptions(value("provider")), selected?.modelID)
    updateVariants()
    fill("smallModel", [["", "(未设置)"], ...allModels()], cfg.small_model)
  }
  function item(title: string, meta: string, click: () => void, active = false) {
    const row = document.createElement("button")
    row.type = "button"
    row.className = "item" + (active ? " itemActive" : "")
    for (const [cls, text] of [["itemTitle", title], ["itemMeta", meta]]) {
      const child = document.createElement("span")
      child.className = cls
      child.textContent = text
      row.append(child)
    }
    row.onclick = click
    return row
  }
  function empty(text: string) {
    const node = document.createElement("p")
    node.className = "empty"
    node.textContent = text
    return node
  }
  function renderProviders() {
    const providers = data?.providers ?? []
    if (selectedProvider !== "__new__" && !providers.some(p => p.id === selectedProvider)) {
      const preferred = ref(configFor(value("providerScope")).model)?.providerID
      selectedProvider = providers.find(p => p.id === preferred)?.id ?? providers[0]?.id ?? ""
    }
    const current = providers.find(p => p.id === selectedProvider)
    const isNew = selectedProvider === "__new__"
    el("providerList").replaceChildren(...(providers.length ? providers.map(p => item(p.name || p.id, p.id + " · " + Object.keys(p.models).length + " 个模型", () => {
      selectedProvider = p.id
      el("providerForm").hidden = el("modelForm").hidden = true
      renderProviders()
    }, p.id === selectedProvider)) : [empty("还没有供应商，点击下方新建。")]))
    el("providerTitle").textContent = isNew ? "新建供应商" : current?.name || current?.id || "未选择供应商"
    el("providerSource").textContent = current ? "ID: " + current.id + " · 来源: " + (current.source || "config") : isNew ? "填写 ID、名称和 API Base URL 后保存。" : "从左侧选择一个供应商，或新建一个。"
    el("editProviderButton").hidden = !current
    el("deleteProvider").hidden = !current || !Object.hasOwn(scopedProviders(), selectedProvider)
    ;(el("newModel") as HTMLButtonElement).disabled = !current
    const models = modelsOf(selectedProvider)
    el("modelCount").textContent = current ? String(models.length) : ""
    el("editModels").replaceChildren(...(models.length ? models.map(m => item(m.name || m.id, m.id + (m.limit?.context ? " · 上下文 " + m.limit.context : ""), () => showModelForm(m))) : [empty(isNew ? "先保存供应商，再为它添加模型。" : "该供应商下还没有模型。")]))
  }
  function showProviderForm() {
    const current = data?.providers.find(p => p.id === selectedProvider)
    const meta = data?.providerMeta[selectedProvider]
    input("customProviderId").value = current?.id ?? ""
    input("customProviderId").disabled = !!current
    input("customProviderName").value = current?.name ?? meta?.name ?? ""
    input("baseURL").value = meta?.baseURL ?? ""
    input("customApiKey").value = ""
    input("customApiKey").placeholder = meta?.hasApiKey ? "留空则保留已保存的 key" : "API Key"
    el("providerForm").hidden = false
  }
  function showModelForm(model?: Model) {
    input("customModelId").disabled = !!model
    input("customModelId").value = model?.id ?? ""
    input("customModelName").value = model?.name ?? ""
    input("contextLength").value = String(model?.limit?.context ?? "")
    input("outputLength").value = String(model?.limit?.output ?? "")
    input("customVariants").value = Object.keys(model?.variants ?? {}).join(", ")
    el("deleteModel").hidden = !model || !Object.hasOwn(scopedProviders()[selectedProvider]?.models ?? {}, model.id)
    el("modelForm").hidden = false
  }
  function renderAgent(agent: string, model: string, variant: string, resetModel: boolean) {
    const selected = data?.agents.find(a => a.name === value(agent))
    if (resetModel) {
      const preferred = selected?.model ?? data?.selectedModel
      fill(model, allModels(), preferred && preferred.providerID + "/" + preferred.modelID)
    }
    const parsed = ref(value(model))
    const variants = parsed ? variantsOf(parsed.providerID, parsed.modelID) : []
    fill(variant, [["", "(默认)"], ...variants.map(v => [v, v] as [string, string])], resetModel ? selected?.variant : undefined)
  }
  function renderAgents() {
    const options = (data?.agents ?? []).map(a => [a.name, a.name] as [string, string])
    for (const id of ["setupAgent", "pluginAgent"]) fill(id, options, value(id))
    input("defaultAgent").value = configFor(value("agentDefaultScope")).default_agent ?? ""
    renderAgent("setupAgent", "agentModel", "agentVariant", true)
    renderAgent("pluginAgent", "pluginAgentModel", "pluginAgentVariant", true)
  }
  function renderPlugins() {
    el("pluginList").replaceChildren(...(plugins.length ? plugins.map((plugin, index) => {
      const row = document.createElement("div")
      row.className = "item"
      const title = document.createElement("span")
      title.className = "itemTitle"
      title.textContent = plugin
      const remove = document.createElement("button")
      remove.className = "link"
      remove.textContent = "移除"
      remove.onclick = () => { plugins.splice(index, 1); pluginsDirty = true; renderPlugins() }
      row.append(title, remove)
      return row
    }) : [empty("还没有插件。")]))
  }
  const syncPlugins = () => {
    const configured = configFor(value("pluginScope")).plugin
    plugins = (Array.isArray(configured) ? configured : []).flatMap(entry => {
      const name = Array.isArray(entry) ? entry[0] : entry
      return typeof name === "string" ? [name] : []
    })
    pluginsDirty = false
    renderPlugins()
  }
  const renderJson = () => { el("config").textContent = JSON.stringify(configFor(value("jsonScope")), null, 2) }
  const save = (mode: string, scope: string, fields: object) => send("saveGraphical", { mode, scope: value(scope), ...fields })
  for (const id of panes) el("tab-" + id).onclick = () => showTab(id)
  select("modelScope").onchange = renderModel
  select("provider").onchange = () => { fill("model", modelOptions(value("provider"))); updateVariants() }
  select("model").onchange = updateVariants
  select("providerScope").onchange = () => { el("providerForm").hidden = el("modelForm").hidden = true; renderProviders() }
  select("agentDefaultScope").onchange = () => { input("defaultAgent").value = configFor(value("agentDefaultScope")).default_agent ?? "" }
  select("setupAgent").onchange = () => renderAgent("setupAgent", "agentModel", "agentVariant", true)
  select("agentModel").onchange = () => renderAgent("setupAgent", "agentModel", "agentVariant", false)
  select("pluginAgent").onchange = () => renderAgent("pluginAgent", "pluginAgentModel", "pluginAgentVariant", true)
  select("pluginAgentModel").onchange = () => renderAgent("pluginAgent", "pluginAgentModel", "pluginAgentVariant", false)
  select("pluginScope").onchange = syncPlugins
  select("jsonScope").onchange = renderJson
  el("reload").onclick = el("refreshJson").onclick = () => send("ready")
  el("saveModel").onclick = () => save("model", "modelScope", { providerID: value("provider"), modelID: value("model"), variant: value("modelVariant") })
  el("saveSmallModel").onclick = () => save("general", "modelScope", { smallModel: value("smallModel") })
  el("newProvider").onclick = () => { selectedProvider = "__new__"; el("modelForm").hidden = true; renderProviders(); showProviderForm() }
  el("editProviderButton").onclick = showProviderForm
  el("deleteProvider").onclick = () => send("deleteProvider", { scope: value("providerScope"), providerID: selectedProvider })
  el("cancelProvider").onclick = () => { if (selectedProvider === "__new__") selectedProvider = ""; input("customApiKey").value = ""; el("providerForm").hidden = true; renderProviders() }
  el("saveProvider").onclick = () => save("provider", "providerScope", { providerID: value("customProviderId"), providerName: value("customProviderName"), baseURL: value("baseURL"), apiKey: value("customApiKey"), newProvider: selectedProvider === "__new__" })
  el("authorize").onclick = () => selectedProvider && selectedProvider !== "__new__" ? send("authorize", { providerID: selectedProvider }) : status("请先选择一个已有供应商。")
  el("newModel").onclick = () => showModelForm()
  el("cancelModel").onclick = () => { el("modelForm").hidden = true }
  el("deleteModel").onclick = () => send("deleteModel", { scope: value("providerScope"), providerID: selectedProvider, modelID: value("customModelId") })
  el("saveModelDef").onclick = () => save("modelDef", "providerScope", { providerID: selectedProvider, modelID: value("customModelId"), modelName: value("customModelName"), contextLength: Number(value("contextLength")) || undefined, outputLength: Number(value("outputLength")) || undefined, variants: value("customVariants").split(",").map(v => v.trim()).filter(Boolean) })
  el("useModelDef").onclick = () => { save("model", "modelScope", { providerID: selectedProvider, modelID: value("customModelId") }); showTab("model") }
  el("saveAgentDefault").onclick = () => save("general", "agentDefaultScope", { defaultAgent: value("defaultAgent") })
  el("saveAgent").onclick = () => save("agent", "agentScope", { agentName: value("setupAgent"), agentVariant: value("agentVariant"), ...refParts("agentModel") })
  el("addPlugin").onclick = () => { const plugin = value("pluginInput").trim(); if (plugin && !plugins.includes(plugin)) { plugins.push(plugin); pluginsDirty = true; renderPlugins() }; input("pluginInput").value = "" }
  el("installPlugins").onclick = () => send("installPlugins", { scope: value("pluginScope"), plugins })
  el("showOutput").onclick = () => send("showOutput")
  el("assistPlugin").onclick = () => {
    if (!value("pluginAgent")) { status("请先选择一个 agent。"); return }
    status("智能体正在处理…")
    send("assistPlugin", { agentName: value("pluginAgent"), plugins, agentVariant: value("pluginAgentVariant"), ...refParts("pluginAgentModel") })
  }
  el("copyJson").onclick = () => send("copyJson", { scope: value("jsonScope") })
  document.querySelectorAll("form").forEach(form => { form.onsubmit = event => event.preventDefault() })
  window.addEventListener("message", ({ data: message }) => {
    if (message.type === "state") {
      data = message.payload
      renderCurrentModel(); renderModel(); renderProviders(); renderAgents(); renderJson()
      if (!pluginsDirty) syncPlugins()
    } else if (message.type === "saved") {
      if (message.providerID) selectedProvider = message.providerID
      input("customApiKey").value = ""
      el("providerForm").hidden = el("modelForm").hidden = true
      status(message.message ?? "已保存，并从 OpenCode 重新载入配置。")
    } else if (message.type === "copied") status("JSON 已复制到剪贴板。")
    else if (message.type === "agentResult") {
      el("agentResult").hidden = false
      el("agentResult").textContent = message.message
      status("智能体已完成。")
    } else if (message.type === "pluginProgress" || message.type === "agentProgress" || message.type === "error") {
      if (message.status === "ready") pluginsDirty = false
      status(message.message)
    }
  })
  showTab("model")
  send("ready")
}
