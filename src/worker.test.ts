import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

function storeWith(seen: string[]): string {
  const claudeDir = mkdtempSync(join(tmpdir(), 'ysk-'))
  const dir = join(claudeDir, 'plugins', 'store')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'cc-plugin-you-should-know_builtin-abc123.json'), JSON.stringify({ seen }))
  writeFileSync(join(dir, 'other-plugin_builtin-abc123.json'), JSON.stringify({ seen: ['nope'] }))
  return claudeDir
}

test('answers the last ten notes, newest first', async () => {
  const seen = Array.from({ length: 12 }, (_, i) => `note ${i}`)
  process.env.CLAUDE_CONFIG_DIR = storeWith(seen)
  const worker = await mountWorker(main, { host: mockHost() })
  const { tips } = (await worker.request('tips.get')) as { tips: string[] }
  assert.equal(tips.length, 10)
  assert.equal(tips[0], 'note 11')
  assert.equal(tips[9], 'note 2')
  await worker.deactivate()
})

test('answers no notes when the mod has never run', async () => {
  const claudeDir = mkdtempSync(join(tmpdir(), 'ysk-empty-'))
  assert.deepEqual(await main.readTips(join(claudeDir, 'plugins', 'store')), [])
})
