import { appendFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { notePrompt } from './note'
import { emptyTranscript, readChunk } from './transcript'
import * as main from './worker'

const line = (record: unknown) => `${JSON.stringify(record)}\n`
const person = (text: string) =>
  line({ type: 'user', entrypoint: 'orca', message: { role: 'user', content: text } })
const agent = (text: string) =>
  line({ type: 'assistant', entrypoint: 'orca', message: { content: [{ type: 'text', text }] } })

test('counts prompts as turns and reads messages, skipping tool results and meta records', () => {
  const chunk =
    person('add tests') +
    line({ type: 'user', message: { content: [{ type: 'tool_result', content: 'ok' }] } }) +
    line({ type: 'user', isMeta: true, message: { content: 'hidden' } }) +
    agent('Added them.') +
    line({ type: 'ai-title', aiTitle: 'Add tests' })
  const state = readChunk(emptyTranscript(), chunk, chunk.length)
  assert.equal(state.isChat, true)
  assert.equal(state.turns, 1)
  assert.deepEqual(state.messages, ['Person: add tests', 'Agent: Added them.'])
  assert.equal(state.title, 'Add tests')
})

test('keeps a line cut across two chunks', () => {
  const whole = person('split me')
  const first = readChunk(emptyTranscript(), whole.slice(0, 10), 10)
  assert.deepEqual(first.messages, [])
  const second = readChunk(first, whole.slice(10), whole.length - 10)
  assert.deepEqual(second.messages, ['Person: split me'])
  assert.equal(second.offset, whole.length)
})

test('marks a terminal session as not a chat', () => {
  const chunk = line({ type: 'user', entrypoint: 'cli', message: { content: 'hi' } })
  assert.equal(readChunk(emptyTranscript(), chunk, chunk.length).isChat, false)
})

test('reads only the bytes appended since the last read', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'ysk-')), 's1.jsonl')
  writeFileSync(path, person('one'))
  const first = await main.readNewLines(path, emptyTranscript())
  appendFileSync(path, person('two'))
  const second = await main.readNewLines(path, first)
  assert.equal(second.turns, 2)
  assert.deepEqual(second.messages, ['Person: one', 'Person: two'])
  assert.equal(await main.readNewLines(path, second), second)
})

test('checks a session every 5 turns, counting from when it is first seen', () => {
  assert.equal(main.isDue(40, undefined), false)
  assert.equal(main.isDue(44, 40), false)
  assert.equal(main.isDue(45, 40), true)
})

test('keeps ten notes per session, newest first, without duplicates', () => {
  const eleven = Array.from({ length: 11 }, (_, i) => `note ${i}`)
  assert.equal(main.addNote(eleven, 'fresh').length, 10)
  assert.deepEqual(main.addNote(['x', 'y'], 'y'), ['y', 'x'])
  assert.deepEqual(main.addNote(undefined, 'first'), ['first'])
})

test('tells Haiku not to repeat earlier notes', () => {
  assert.ok(notePrompt(['The agent skipped a test.']).includes('- The agent skipped a test.'))
  assert.ok(!notePrompt([]).includes('Earlier notes'))
})

test('answers the stored notes to the panel', async () => {
  process.env.CLAUDE_CONFIG_DIR = mkdtempSync(join(tmpdir(), 'ysk-home-'))
  mkdirSync(join(process.env.CLAUDE_CONFIG_DIR, 'projects'))
  const host = mockHost({ storage: { notes: { s1: { notes: ['a note'] } } } })
  const worker = await mountWorker(main, { host })
  assert.deepEqual(await worker.request('notes.get'), { bySession: { s1: { notes: ['a note'] } } })
  await worker.deactivate()
})
