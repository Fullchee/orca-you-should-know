import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

function claudeDirWith(sessions: unknown[]): string {
  const claudeDir = mkdtempSync(join(tmpdir(), 'ysk-'))
  const dir = join(claudeDir, 'plugins', 'store')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cc-plugin-you-should-know_builtin-abc123.json'), JSON.stringify({ sessions }))
  writeFileSync(join(dir, 'other-plugin_builtin-abc123.json'), JSON.stringify({ sessions: [] }))
  return claudeDir
}

test('keeps the note each session shows, newest first, after the mod clears it', async () => {
  process.env.CLAUDE_CONFIG_DIR = claudeDirWith([
    { id: 'a', view: { kind: 'offer', line: 'new note' } },
    { id: 'b', askedTurn: 't1' }
  ])
  const host = mockHost({ storage: { notes: { a: ['old note'] } } })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('notes.get'), {
    bySession: { a: ['new note', 'old note'] }
  })
  await worker.deactivate()
})

test('answers no notes when the mod has never run', async () => {
  const claudeDir = mkdtempSync(join(tmpdir(), 'ysk-empty-'))
  assert.deepEqual(await main.readShownNotes(join(claudeDir, 'plugins', 'store')), {})
})

test('adds a shown note once and keeps ten per session', () => {
  const eleven = Array.from({ length: 11 }, (_, i) => `note ${i}`)
  assert.equal(main.addShownNotes({ a: ['same'] }, { a: 'same' }), null)
  assert.deepEqual(main.addShownNotes({ a: eleven }, { a: 'fresh' })?.a.length, 10)
  assert.deepEqual(main.addShownNotes({ a: ['x', 'y'] }, { a: 'y' }), { a: ['y', 'x'] })
})
