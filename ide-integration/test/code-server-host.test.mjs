import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { access, mkdtemp, writeFile, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { promisify } from "node:util"
import { test } from "node:test"

test("setup rejects a VS Code CLI before creating IDE data or installing extensions", async () => {
  const temp = await mkdtemp(path.join(os.tmpdir(), "opencode-ide-host-"))
  try {
    const cli = path.join(temp, "code-server")
    await writeFile(cli, '#!/bin/sh\nprintf "1.145.2\\n302bc774\\nx64\\n"\n', { mode: 0o700 })
    const data = path.join(temp, "runtime")
    await assert.rejects(promisify(execFile)(process.execPath, ["scripts/setup.mjs"], {
      env: { ...process.env, CODE_SERVER_BIN: cli, OPENCODE_IDE_DATA_DIR: data },
    }), /CODE_SERVER_BIN.*code-server/)
    await assert.rejects(access(data), { code: "ENOENT" })
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
})
