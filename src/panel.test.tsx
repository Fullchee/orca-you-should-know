import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

const agentsList = {
  agents: [
    { terminalId: 't1', title: 'claude: tests', agent: 'claude', state: 'done', stateStartedAt: 0, sessionId: 's1' },
    { terminalId: 't2', title: 'chat tab', agent: 'claude', state: 'done', stateStartedAt: 0, sessionId: 's2' }
  ]
}

test("shows only the focused workspace's sessions and updates on new notes", async () => {
  const host = mockHost({
    results: { 'agents.list': agentsList },
    requests: { 'notes.get': () => ({ bySession: { s1: { title: 'Fix login', notes: ['newest', 'older'], lessons: [{ mistake: 'Ran the wrong test command.', fix: 'Add a make target.', category: 'tooling' }] }, other: { notes: ['elsewhere'] } } }) }
  })
  const view = await mount(panel, { host })
  assert.ok(view.find({ text: 'Fix login' }))
  assert.ok(view.find({ text: /newest/ }))
  assert.ok(view.find({ text: 'older' }))
  assert.ok(view.find({ text: 'Ran the wrong test command.' }))
  assert.ok(view.find({ text: /Add a make target/ }))
  assert.equal(view.find({ text: /elsewhere/ }), null)
  assert.equal(view.find({ text: 'chat tab' }), null)

  await view.post('notes.changed', { bySession: { s1: { notes: ['brand new'] } } })
  assert.ok(view.find({ text: /brand new/ }))
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('explains where notes come from when the workspace has none', async () => {
  const host = mockHost({
    results: { 'agents.list': agentsList },
    requests: { 'notes.get': () => ({ bySession: {} }) }
  })
  const view = await mount(panel, { host })
  assert.ok(view.find({ label: 'No notes in this workspace' }))
  await view.unmount()
})
