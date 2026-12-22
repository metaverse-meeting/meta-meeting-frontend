import assert from 'node:assert/strict'
import { test } from 'node:test'
import { availableCandidates, EMPTY_MATCHING, updateDemoMatching } from '../src/matching/demoMatching.ts'

test('demo tickets gate candidate access and each request spends at most one ticket', () => {
  const initial = EMPTY_MATCHING
  assert.deepEqual(availableCandidates(initial), [])
  assert.equal(updateDemoMatching(initial, { type: 'request', id: 'cloud' }), initial)
  const earned = updateDemoMatching(initial, { type: 'award', count: 3 })
  assert.equal(availableCandidates(earned).length, 2)
  const pending = updateDemoMatching(earned, { type: 'request', id: 'cloud' })
  assert.equal(pending.tickets, 2)
  assert.equal(pending.requests.cloud, 'pending')
  assert.equal(updateDemoMatching(pending, { type: 'request', id: 'cloud' }), pending)
  const exhausted = updateDemoMatching(pending, { type: 'request', id: 'sprout' })
  assert.equal(exhausted.tickets, 1)
  assert.deepEqual(availableCandidates(exhausted), [])
  assert.equal(initial.tickets, 0)
})

test('only accepted demo requests can chat, with messages scoped to the candidate', () => {
  let state = updateDemoMatching(EMPTY_MATCHING, { type: 'award', count: 2 })
  state = updateDemoMatching(state, { type: 'request', id: 'cloud' })
  assert.equal(updateDemoMatching(state, { type: 'send', id: 'cloud', text: '안녕' }), state)
  state = updateDemoMatching(state, { type: 'respond', id: 'cloud' })
  state = updateDemoMatching(state, { type: 'request', id: 'sprout' })
  state = updateDemoMatching(state, { type: 'respond', id: 'sprout' })
  assert.deepEqual(state.requests, { cloud: 'accepted', sprout: 'rejected' })
  assert.equal(updateDemoMatching(state, { type: 'send', id: 'sprout', text: '안녕' }), state)
  assert.equal(updateDemoMatching(state, { type: 'send', id: 'cloud', text: '  ' }), state)
  state = updateDemoMatching(state, { type: 'send', id: 'cloud', text: ' 반가워요 ' })
  assert.equal(state.chats.cloud?.length, 2)
  assert.deepEqual(state.chats.cloud?.[0], { sender: 'me', text: '반가워요' })
  assert.equal(state.chats.sprout, undefined)
})
