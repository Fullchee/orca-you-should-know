// No build step: Orca strips the types and compiles the JSX when the panel loads.
import {
  atom,
  Badge,
  Callout,
  EmptyState,
  Heading,
  host,
  on,
  plugin,
  read,
  Row,
  set,
  Stack,
  Text,
  type PanelContext
} from 'orca'

type Agent = { sessionId?: string | null; title: string | null }

/** null until the worker answers. */
type Lesson = { mistake: string; fix: string; category: string }
type SessionNotes = { title?: string; notes: string[]; lessons?: Lesson[] }

const notes = atom<Record<string, SessionNotes> | null>(null)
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
    if (!session?.notes.length && !session?.lessons?.length) return []
    return [{ title: session.title ?? agent.title, notes: session.notes, lessons: session.lessons ?? [] }]
  })
  if (withNotes.length === 0) {
    return (
      <EmptyState
        title="No notes in this workspace"
        description="Every 5 turns, Haiku reads each chat tab and notes what you should know and any mistake worth a fix."
      />
    )
  }
  return (
    <Stack gap="lg">
      {withNotes.map(({ title, notes: [latest, ...older], lessons }) => (
        <Stack gap="sm" key={title ?? latest ?? lessons[0]?.mistake}>
          <Heading level={3}>{title ?? 'Claude chat'}</Heading>
          {latest && <Callout title="Latest">{latest}</Callout>}
          {older.map((note) => (
            <Text key={note} size="sm" muted>
              {note}
            </Text>
          ))}
          {lessons.length > 0 && <Text weight="semibold">Lessons</Text>}
          {lessons.map((lesson) => (
            <Stack gap="xs" key={lesson.mistake}>
              <Row gap="xs" align="start">
                <Badge tone="warning">{lesson.category}</Badge>
                <Text size="sm">{lesson.mistake}</Text>
              </Row>
              <Text size="sm" muted>
                Fix: {lesson.fix}
              </Text>
            </Stack>
          ))}
        </Stack>
      ))}
    </Stack>
  )
}
