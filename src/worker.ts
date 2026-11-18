import { watch, type FSWatcher } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'

// The mod keeps the note a session is showing in that session's `view.line` and clears it once
// the person moves on, so this worker copies each one into storage while it is there.
const STORE_PREFIX = 'cc-plugin-you-should-know_builtin-'
const KEPT_PER_SESSION = 10
const NOTES = 'notes'

type NotesBySession = Record<string, string[]>
type StoreSession = { id: string; view?: { line?: string } }

export function storeDir(): string {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')
  return join(claudeDir, 'plugins', 'store')
}

/** The note each session shows right now, by session id. */
export async function readShownNotes(dir: string): Promise<Record<string, string>> {
  const names = await readdir(dir).catch(() => [])
  const store = names.find((name) => name.startsWith(STORE_PREFIX) && name.endsWith('.json'))
  if (!store) return {}
  const { sessions } = JSON.parse(await readFile(join(dir, store), 'utf8')) as {
    sessions?: StoreSession[]
  }
  const shown: Record<string, string> = {}
  for (const session of sessions ?? []) {
    if (session.view?.line) shown[session.id] = session.view.line
  }
  return shown
}

export function addShownNotes(
  known: NotesBySession,
  shown: Record<string, string>
): NotesBySession | null {
  let changed = false
  const next = { ...known }
  for (const [sessionId, line] of Object.entries(shown)) {
    const notes = next[sessionId] ?? []
    if (notes[0] === line) continue
    next[sessionId] = [line, ...notes.filter((note) => note !== line)].slice(0, KEPT_PER_SESSION)
    changed = true
  }
  return changed ? next : null
}

let watcher: FSWatcher | undefined

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const dir = storeDir()
  const known = async () => ((await orca.storage.get(NOTES)) ?? {}) as NotesBySession

  async function sync(): Promise<void> {
    try {
      const next = addShownNotes(await known(), await readShownNotes(dir))
      if (!next) return
      await orca.storage.set(NOTES, next)
      orca.panels.post('notes.changed', { bySession: next })
    } catch (error) {
      orca.log(`could not read the mod's notes: ${String(error)}`)
    }
  }

  orca.panels.handle('notes.get', async () => {
    await sync()
    return { bySession: await known() }
  })
  // Agent activity restarts a stopped worker, so a note shown meanwhile is still caught.
  orca.events.on('agent.status.changed', sync)

  let pending: ReturnType<typeof setTimeout> | undefined
  // The mod rewrites the file by rename, so watch the folder rather than the file.
  watcher = watch(dir, (_event, name) => {
    if (!name?.startsWith(STORE_PREFIX)) return
    clearTimeout(pending)
    pending = setTimeout(sync, 300)
  })
  await sync()
}

export function deactivate(): void {
  watcher?.close()
}
