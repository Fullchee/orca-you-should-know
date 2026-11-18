// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

declare module 'orca' {
  interface PluginRequests {
    /** The mod's notes, newest first. */
    'tips.get': { output: { tips: string[] } }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel when the mod writes a new note. */
    'tips.changed': { tips: string[] }
  }
}
