// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

declare module 'orca' {
  /** A mistake the agent made, and where a fix to its setup goes (a `/retro` category). */
  type Lesson = { mistake: string; fix: string; category: string }
  /** A chat's title, notes and lessons, newest first. */
  type SessionNotes = { title?: string; notes: string[]; lessons?: Lesson[] }
  /** By Claude Code session id. */
  type NotesBySession = Record<string, SessionNotes>

  interface PluginRequests {
    'notes.get': { output: { bySession: NotesBySession } }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel when a session gets a new note. */
    'notes.changed': { bySession: NotesBySession }
  }
}
