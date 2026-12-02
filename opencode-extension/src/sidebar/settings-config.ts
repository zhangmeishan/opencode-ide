import * as fs from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"
import { applyEdits, findNodeAtLocation, modify, parse, parseTree, type ParseError } from "jsonc-parser"
import { record, type OpenCodeConfig } from "./settings-models"

export type SettingEdit = { keys: string[]; value: unknown }

const read = (file: string): Promise<string | undefined> => fs.readFile(file, "utf8").catch(error => {
  if (error.code !== "ENOENT") throw error
  return undefined
})

function parseConfig(before: string | undefined) {
  const errors: ParseError[] = []
  const data = parse(before ?? "{}", errors, { allowTrailingComma: true })
  if (errors.length || !data || typeof data !== "object" || Array.isArray(data)) throw new Error("现有 OpenCode 配置不是有效 JSON/JSONC")
  return record(data)
}

async function workspaceConfig(dir: string): Promise<{ file: string; before?: string; data: OpenCodeConfig }> {
  const jsonc = path.join(dir, "opencode.jsonc")
  const json = path.join(dir, "opencode.json")
  const jsoncText = await read(jsonc)
  const file = jsoncText === undefined ? json : jsonc
  const before = jsoncText ?? await read(json)
  return { file, before, data: parseConfig(before) }
}

export async function readWorkspaceConfig(dir: string) {
  return (await workspaceConfig(dir)).data
}

export async function editWorkspaceConfig(dir: string, edits: (config: OpenCodeConfig) => SettingEdit[]) {
  const { file, before, data } = await workspaceConfig(dir)
  await applyConfigEdits(file, before, edits(data))
  return file
}

async function applyConfigEdits(file: string, before: string | undefined, edits: SettingEdit[]) {
  let text = before ?? "{\"$schema\":\"https://opencode.ai/config.json\"}\n"
  for (const { keys, value } of edits) {
    const tree = value === undefined ? parseTree(text) : undefined
    if (value === undefined && (!tree || !findNodeAtLocation(tree, keys))) continue
    text = applyEdits(text, modify(text, keys, value, { formattingOptions: { insertSpaces: true, tabSize: 2 } }))
  }
  if (text === before || !edits.length) return
  if (await read(file) !== before) throw new Error("配置已被其他窗口修改，请刷新后重试")
  await fs.writeFile(file, text, { mode: 0o600 })
}

async function globalConfigFiles() {
  const dir = path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config"), "opencode")
  const files = []
  for (const name of ["config.json", "opencode.json", "opencode.jsonc"]) {
    const file = path.join(dir, name)
    const before = await read(file)
    if (before !== undefined) files.push({ file, before, data: parseConfig(before) })
  }
  return files
}

function mergeConfig(base: OpenCodeConfig, next: OpenCodeConfig): OpenCodeConfig {
  return Object.fromEntries([
    ...Object.entries(base),
    ...Object.entries(next).map(([key, value]) => [key, value && typeof value === "object" && !Array.isArray(value)
      ? mergeConfig(Object.hasOwn(base, key) ? record(base[key]) : {}, record(value)) : value]),
  ])
}

export async function readGlobalConfig() {
  return (await globalConfigFiles()).reduce<OpenCodeConfig>((config, entry) => mergeConfig(config, entry.data), {})
}

// The global PATCH endpoint rejects null entries under provider/models. Edit the
// source files instead; updating only the last file would reveal older definitions.
export async function editGlobalConfig(edits: (config: OpenCodeConfig) => SettingEdit[], validate?: (config: OpenCodeConfig) => void) {
  const files = await globalConfigFiles()
  validate?.(files.reduce<OpenCodeConfig>((config, entry) => mergeConfig(config, entry.data), {}))
  for (const { file, before, data } of files) await applyConfigEdits(file, before, edits(data))
}
