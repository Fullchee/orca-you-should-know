// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

declare module 'orca' {
  /** Each Claude Code session id's notes, newest first. */
  type NotesBySession = Record<string, string[]>

  interface PluginRequests {
    'notes.get': { output: { bySession: NotesBySession } }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel when a session gets a new note. */
    'notes.changed': { bySession: NotesBySession }
  }
}
