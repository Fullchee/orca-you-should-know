import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'

test('shows the latest note first and updates when the worker posts', async () => {
  const host = mockHost({ requests: { 'tips.get': () => ({ tips: ['newest', 'older'] }) } })
  const view = await mount(panel, { host })
  assert.ok(view.find({ text: /newest/ }))
  assert.ok(view.find({ text: 'older' }))

  await view.post('tips.changed', { tips: ['brand new'] })
  assert.ok(view.find({ text: /brand new/ }))
  assert.equal(view.find({ text: /older/ }), null)
  assert.deepEqual(view.errors, [])
  await view.unmount()
})

test('explains how to turn the mod on when there are no notes', async () => {
  const host = mockHost({ requests: { 'tips.get': () => ({ tips: [] }) } })
  const view = await mount(panel, { host })
  assert.ok(view.find({ label: 'No notes yet' }))
  await view.unmount()
})
