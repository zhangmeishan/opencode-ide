import { execFile } from "node:child_process"
import { promisify } from "node:util"
import path from "node:path"

// Accounts visibility is profile storage, not a VS Code configuration setting.
// Apply before launching this IDE's code-server; never touch other IDE user data.
export async function hideAccounts(userData) {
  await promisify(execFile)("python3", ["-c", `import pathlib, sqlite3, sys
user = pathlib.Path(sys.argv[1]) / 'User'
profiles = [user / 'globalStorage']
if (user / 'profiles').exists():
 profiles += [p / 'globalStorage' for p in (user / 'profiles').iterdir() if p.is_dir()]
for folder in profiles:
 folder.mkdir(parents=True, exist_ok=True)
 with sqlite3.connect(folder / 'state.vscdb', timeout=10) as db:
  db.execute('CREATE TABLE IF NOT EXISTS ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)')
  db.execute('INSERT OR REPLACE INTO ItemTable(key,value) VALUES (?,?)', ('workbench.activity.showAccounts', 'false'))
`, path.resolve(userData)], { timeout: 15000 })
}

// Seed the native tab bar once per profile. Later pin/unpin actions belong to the user.
export async function pinFilePreview(userData) {
  await promisify(execFile)("python3", ["-c", `import json, pathlib, sqlite3, sys
user = pathlib.Path(sys.argv[1]) / 'User'
profiles = [user / 'globalStorage']
if (user / 'profiles').exists():
 profiles += [p / 'globalStorage' for p in (user / 'profiles').iterdir() if p.is_dir()]
key = 'workbench.auxiliarybar.pinnedPanels'
marker = 'opencode-ide.filePreviewTabInitialized'
prefix = 'workbench.view.extension.opencode-ide-'
preview = prefix + 'results'
for folder in profiles:
 folder.mkdir(parents=True, exist_ok=True)
 with sqlite3.connect(folder / 'state.vscdb', timeout=10) as db:
  db.execute('CREATE TABLE IF NOT EXISTS ItemTable (key TEXT UNIQUE ON CONFLICT REPLACE, value BLOB)')
  if db.execute('SELECT 1 FROM ItemTable WHERE key=?', (marker,)).fetchone():
   continue
  stored = db.execute('SELECT value FROM ItemTable WHERE key=?', (key,)).fetchone()
  tabs = json.loads(stored[0]) if stored else []
  for i, suffix in enumerate(['secondary', 'sessions', 'todo', 'subagents', 'files'], 101):
   tab_id = prefix + 'chat-' + suffix
   if not any(tab['id'] == tab_id for tab in tabs):
    tabs.append({'id': tab_id, 'pinned': True, 'visible': True, 'order': i})
  existing = next((tab for tab in tabs if tab['id'] == preview), None)
  tabs = [tab for tab in tabs if tab['id'] != preview]
  tabs.append(existing if existing is not None else {'id': preview, 'pinned': True, 'visible': True, 'order': 106})
  db.execute('INSERT OR REPLACE INTO ItemTable(key,value) VALUES (?,?)', (key, json.dumps(tabs)))
  db.execute('INSERT INTO ItemTable(key,value) VALUES (?,?)', (marker, 'true'))
`, path.resolve(userData)], { timeout: 15000 })
}
