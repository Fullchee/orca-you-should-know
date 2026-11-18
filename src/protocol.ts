// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

declare module 'orca' {
  /** A chat's title and its notes, newest first. */
  type SessionNotes = { title?: string; notes: string[] }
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
