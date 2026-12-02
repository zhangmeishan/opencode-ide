import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"

export const root = fileURLToPath(new URL("../", import.meta.url))
export const runtime = path.resolve(process.env.OPENCODE_IDE_DATA_DIR || path.join(root, ".runtime"))
export const userData = path.join(runtime, "user-data")
export const extensions = path.join(runtime, "extensions")
export const codeServer = process.env.CODE_SERVER_BIN || "code-server"
export const artifacts = path.join(root, "artifacts")
function cliEnv() {
  const env = { ...process.env }
  for (const key of ["CODE_SERVER_PARENT_PID", "VSCODE_IPC_HOOK_CLI", "CODE_SERVER_SESSION_SOCKET", "ELECTRON_RUN_AS_NODE"]) delete env[key]
  return env
}
export function requireCodeServer() {
  const env = cliEnv()
  delete env.PASSWORD
  delete env.HASHED_PASSWORD
  const result = spawnSync(codeServer, ["--config", "/dev/null", "--version", "--json"], { encoding: "utf8", env, timeout: 15000 })
  if (result.status === 0) {
    try { if (typeof JSON.parse(result.stdout)?.codeServer === "string") return } catch {}
  }
  throw new Error(`CODE_SERVER_BIN 必须指向独立的 Coder code-server 启动器（不是 VS Code / Remote SSH CLI）：${codeServer}`)
}
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", env: cliEnv(), ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} failed (exit ${result.status})`)
  return result
}
export const vsce = path.join(root, "node_modules/@vscode/vsce/vsce")
