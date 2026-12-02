import type { ProviderInfo } from "../core/sdk"

export type OpenCodeConfig = Record<string, unknown>

export function record(value: unknown): OpenCodeConfig {
  return value && typeof value === "object" && !Array.isArray(value) ? value as OpenCodeConfig : {}
}

// Project API responses include inherited configuration. Keep the two on-disk layers separate.
export function mergeSettingsProviders(catalog: ProviderInfo[], ...configs: OpenCodeConfig[]) {
  const providers = new Map(catalog.map(p => [p.id, { id: p.id, name: p.name, models: Object.fromEntries(Object.entries(p.models ?? {}).map(([id, m]) => [id, modelSummary(id, m)])) }]))
  for (const config of configs) {
    for (const [id, entry] of Object.entries(record(config.provider))) {
      const source = record(entry)
      const provider = providers.get(id) ?? { id, name: undefined, models: {} }
      if (typeof source.name === "string") provider.name = source.name
      for (const [model, fields] of Object.entries(record(source.models))) {
        const base = Object.hasOwn(provider.models, model) ? provider.models[model] : undefined
        const summary = modelSummary(model, fields)
        provider.models = { ...provider.models, [model]: {
          id: summary.id, name: summary.name ?? base?.name,
          variants: { ...base?.variants, ...summary.variants }, limit: { ...base?.limit, ...summary.limit },
        } }
      }
      providers.set(id, provider)
    }
  }
  return [...providers.values()]
}

function modelSummary(id: string, value: unknown) {
  const model = record(value)
  const limit = record(model.limit)
  return {
    id: typeof model.id === "string" ? model.id : id,
    name: typeof model.name === "string" ? model.name : undefined,
    variants: Object.fromEntries(Object.keys(record(model.variants)).map(name => [name, {}])),
    limit: {
      ...(typeof limit.context === "number" ? { context: limit.context } : {}),
      ...(typeof limit.output === "number" ? { output: limit.output } : {}),
    },
  }
}

export function modelReference(value: unknown) {
  if (typeof value !== "string") return
  const at = value.indexOf("/")
  if (at > 0 && at < value.length - 1) return { providerID: value.slice(0, at), modelID: value.slice(at + 1) }
}

export function resolveSettingsModel(workspace: OpenCodeConfig, global: OpenCodeConfig, defaults: Record<string, string>, effective: unknown) {
  const local = modelReference(workspace.model)
  if (local) return { ...local, source: "workspace" }
  const shared = modelReference(global.model)
  if (shared) return { ...shared, source: "global" }
  const inherited = modelReference(effective) ?? modelReference(Object.entries(defaults).map(([p, m]) => `${p}/${m}`)[0])
  return inherited && { ...inherited, source: "opencode-default" }
}

export function modelVariant(config: OpenCodeConfig, provider: string, model: string) {
  const providerConfig = record(record(config.provider)[provider])
  const variant = record(record(record(providerConfig.models)[model]).options).variant
  return typeof variant === "string" ? variant : undefined
}

export function redactConfig(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactConfig)
  if (!value || typeof value !== "object") return value
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key,
    /(?:api.?key|access.?key|token|secret|password|authorization|credential|^(?:headers|env|environment)$)/i.test(key) ? (child ? "••••••••" : child) : redactConfig(child),
  ]))
}
