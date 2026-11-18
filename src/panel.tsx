// No build step: Orca strips the types and compiles the JSX when the panel loads.
import {
  atom,
  Callout,
  EmptyState,
  plugin,
  read,
  Separator,
  set,
  Stack,
  Text,
  type PanelContext
} from 'orca'

/** Newest first; null until the worker answers. */
const tips = atom<string[] | null>(null)

export function setup(ctx: PanelContext): void {
  ctx.subscriptions.push(plugin.on('tips.changed', (payload) => set(tips, payload.tips)))
  void plugin.request('tips.get').then((answer) => set(tips, answer.tips))
}

export default function Panel() {
  const all = read(tips)
  if (all === null) return <Text muted>Loading…</Text>
  if (all.length === 0) {
    return (
      <EmptyState
        title="No notes yet"
        description="Turn on cc-plugin-you-should-know@builtin in Claude Code. Its notes appear here."
      />
    )
  }
  const [latest, ...older] = all
  return (
    <Stack gap="md">
      <Callout title="Latest">{latest}</Callout>
      {older.length > 0 && <Separator />}
      {older.map((tip) => (
        <Text key={tip} size="sm" muted>
          {tip}
        </Text>
      ))}
    </Stack>
  )
}
