import { watch, type FSWatcher } from 'node:fs'
import { open, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import type { OrcaWorkerApi } from 'orca/worker'
import { reviewChat, type Lesson } from './note'
import { emptyTranscript, readChunk, type TranscriptState } from './transcript'

// Orca chat tabs give Claude Code no display, so its "You should know" mod never runs there.
// This worker plays that mod for chat tabs: every few turns it asks Haiku for a note.
const TURNS_BETWEEN_NOTES = 5
const KEPT_PER_SESSION = 10
// A chat writes in bursts while it works; waiting for quiet usually lands after the reply.
const SETTLE_MS = 30_000
const NOTES = 'notes'
const CHECKED_TURNS = 'checkedTurns'

type NotesBySession = Record<string, { title?: string; notes: string[]; lessons?: Lesson[] }>
type TurnsBySession = Record<string, number>

export function projectsDir(): string {
  const claudeDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude')
  return join(claudeDir, 'projects')
}

export async function readNewLines(path: string, state: TranscriptState): Promise<TranscriptState> {
  const { size } = await stat(path)
  if (size <= state.offset) return state
  const file = await open(path, 'r')
  try {
    const buffer = Buffer.alloc(size - state.offset)
    await file.read(buffer, 0, buffer.length, state.offset)
    return readChunk(state, buffer.toString('utf8'), buffer.length)
  } finally {
    await file.close()
  }
}

export function addNewest<T>(items: T[] | undefined, item: T, key: (item: T) => string): T[] {
  const others = (items ?? []).filter((other) => key(other) !== key(item))
  return [item, ...others].slice(0, KEPT_PER_SESSION)
}

/** A session's first sighting starts its count, so old chats don't all get checked at once. */
export function isDue(turns: number, checkedTurns: number | undefined): boolean {
  return checkedTurns !== undefined && turns - checkedTurns >= TURNS_BETWEEN_NOTES
}

const transcripts = new Map<string, TranscriptState>()
const settling = new Map<string, ReturnType<typeof setTimeout>>()
let watcher: FSWatcher | undefined
// One Haiku call at a time keeps a burst of finished turns from starting many processes.
let queue: Promise<void> = Promise.resolve()

export default async function activate(orca: OrcaWorkerApi): Promise<void> {
  const notes = async () => ((await orca.storage.get(NOTES)) ?? {}) as NotesBySession
  const checkedTurns = async () =>
    ((await orca.storage.get(CHECKED_TURNS)) ?? {}) as TurnsBySession

  async function check(sessionId: string, state: TranscriptState): Promise<void> {
    const checked = await checkedTurns()
    if (!isDue(state.turns, checked[sessionId])) {
      if (checked[sessionId] === undefined) {
        await orca.storage.set(CHECKED_TURNS, { ...checked, [sessionId]: state.turns })
      }
      return
    }
    await orca.storage.set(CHECKED_TURNS, { ...checked, [sessionId]: state.turns })
    const session = (await notes())[sessionId] ?? { notes: [] }
    const { note, lesson } = await reviewChat(state.messages, {
      notes: session.notes,
      lessons: session.lessons ?? []
    })
    orca.log(`session ${sessionId} turn ${state.turns}: ${note ?? 'no note'} | ${lesson?.mistake ?? 'no lesson'}`)
    if (!note && !lesson) return
    const next = {
      ...(await notes()),
      [sessionId]: {
        title: state.title,
        notes: note ? addNewest(session.notes, note, (n) => n) : session.notes,
        lessons: lesson ? addNewest(session.lessons, lesson, (l) => l.mistake) : session.lessons
      }
    }
    await orca.storage.set(NOTES, next)
    orca.panels.post('notes.changed', { bySession: next })
  }

  async function onTranscriptChange(path: string): Promise<void> {
    const sessionId = basename(path, '.jsonl')
    const state = await readNewLines(path, transcripts.get(path) ?? emptyTranscript())
    transcripts.set(path, state)
    if (!state.isChat) return
    queue = queue
      .then(() => check(sessionId, state))
      .catch((error) => orca.log(`note for ${sessionId} failed: ${String(error)}`))
  }

  orca.panels.handle('notes.get', async () => ({ bySession: await notes() }))
  // Orca stops an idle worker; agent activity starts it again so the watcher below keeps running.
  orca.events.on('agent.status.changed', () => {})

  watcher = watch(projectsDir(), { recursive: true }, (_event, name) => {
    if (!name?.endsWith('.jsonl') || name.includes('/subagents/')) return
    const path = join(projectsDir(), name)
    clearTimeout(settling.get(path))
    settling.set(
      path,
      setTimeout(() => {
        settling.delete(path)
        onTranscriptChange(path).catch((error) => orca.log(`could not read ${name}: ${String(error)}`))
      }, SETTLE_MS)
    )
  })
  orca.log('watching chat transcripts')
}

export function deactivate(): void {
  watcher?.close()
  for (const timer of settling.values()) clearTimeout(timer)
}
