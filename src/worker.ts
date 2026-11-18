import { watch, type FSWatcher } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

// The mod appends each note it shows to `seen`, keeping the last 50; the hash suffix varies.
const STORE_PREFIX = 'cc-plugin-you-should-know_builtin-'
const SHOWN = 10

export function storeDir(): string {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')
  return join(claudeDir, 'plugins', 'store')
}

export async function readTips(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => [])
  const store = names.find((name) => name.startsWith(STORE_PREFIX) && name.endsWith('.json'))
  if (!store) return []
  const { seen } = JSON.parse(await readFile(join(dir, store), 'utf8')) as { seen?: string[] }
  return (seen ?? []).slice(-SHOWN).reverse()
}

let watcher: FSWatcher | undefined

export default function activate(orca: OrcaWorkerApi): void {
  const dir = storeDir()
  orca.panels.handle('tips.get', async () => ({ tips: await readTips(dir) }))

  let pending: ReturnType<typeof setTimeout> | undefined
  // The mod rewrites the file by rename, so watch the folder rather than the file.
  watcher = watch(dir, (_event, name) => {
    if (!name?.startsWith(STORE_PREFIX)) return
    clearTimeout(pending)
    pending = setTimeout(async () => {
      try {
        orca.panels.post('tips.changed', { tips: await readTips(dir) })
      } catch (error) {
        orca.log(`could not read the mod's notes: ${String(error)}`)
      }
    }, 300)
  })
}

export function deactivate(): void {
  watcher?.close()
}
