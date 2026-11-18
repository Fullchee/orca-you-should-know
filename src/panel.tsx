// No build step: Orca strips the types and compiles the JSX when the panel loads.
import {
  atom,
  Callout,
  EmptyState,
  Heading,
  host,
  on,
  plugin,
  read,
  set,
  Stack,
  Text,
  type PanelContext
} from 'orca'

type Agent = { sessionId?: string | null; title: string | null }

/** null until the worker answers. */
const notes = atom<Record<string, { title?: string; notes: string[] }> | null>(null)
/** The focused workspace's agents. */
const agents = atom<Agent[]>([])

async function refreshAgents(): Promise<void> {
  set(agents, (await host.call('agents.list')).agents)
}

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(
    plugin.on('notes.changed', (payload) => set(notes, payload.bySession)),
    on('workspace.changed', refreshAgents),
    on('agent.status.changed', refreshAgents)
  )
  void plugin.request('notes.get').then((answer) => set(notes, answer.bySession))
  void refreshAgents()
}

export default function Panel() {
  const bySession = read(notes)
  if (bySession === null) return <Text muted>Loading…</Text>
  const withNotes = read(agents).flatMap((agent) => {
    const session = agent.sessionId ? bySession[agent.sessionId] : undefined
    return session?.notes.length ? [{ title: session.title ?? agent.title, notes: session.notes }] : []
  })
  if (withNotes.length === 0) {
    return (
      <EmptyState
        title="No notes in this workspace"
        description="Every 5 turns, Haiku reads each chat tab and writes a note when there is something you should know."
      />
    )
  }
  return (
    <Stack gap="lg">
      {withNotes.map(({ title, notes: [latest, ...older] }) => (
        <Stack gap="sm" key={title ?? latest}>
          <Heading level={3}>{title ?? 'Claude chat'}</Heading>
          <Callout title="Latest">{latest}</Callout>
          {older.map((note) => (
            <Text key={note} size="sm" muted>
              {note}
            </Text>
          ))}
        </Stack>
      ))}
    </Stack>
  )
}
