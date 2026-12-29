import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceGroup, GROUP_TIMINGS, startGroupSession, TALK_ROUNDS } from '../src/game/groupSessionDemo.ts'

test('real-time session has a 2-minute intro and three 5-minute conversations', () => {
  const timing = GROUP_TIMINGS.standard
  let state = startGroupSession(10, timing)
  assert.equal(state.deadlineAt - state.time, 120_000)
  state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
  assert.equal(state.phase, 'select')
  for (let round = 1; round <= TALK_ROUNDS; round++) {
    state = advanceGroup(timing, state, { type: 'choose', choice: 'B', now: state.time + 1 })
    assert.equal(state.phase, 'talk')
    assert.equal(state.round, round)
    assert.equal(state.question, round - 1)
    assert.equal(state.deadlineAt - state.time, 300_000)
    assert.equal(state.choices?.length, 4)
    assert.equal(state.choices?.[0], 'B')
    assert.equal(typeof state.firstSpeaker, 'number')
    state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
    if (round < TALK_ROUNDS) {
      assert.equal(state.phase, 'vote')
      state = advanceGroup(timing, state, { type: 'vote', vote: 'next', now: state.time + 1 })
      assert.deepEqual(state.voteResult, { next: 3, keep: 1 })
    }
  }
  assert.equal(state.phase, 'finished')
  assert.equal(advanceGroup(timing, state, { type: 'tick', now: state.time + 100 }), state)
})

test('timeouts default to skip and a tied vote continues without naming a new speaker', () => {
  const timing = GROUP_TIMINGS.quick
  let state = startGroupSession(0, timing)
  assert.equal(state.deadlineAt, 12_000)
  state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
  state = advanceGroup(timing, state, { type: 'choose', choice: 'A', now: state.deadlineAt })
  assert.equal(state.choices?.[0], 'skip')
  assert.equal(state.deadlineAt - state.time, 24_000)
  const choices = state.choices
  state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
  state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
  assert.equal(state.phase, 'talk')
  assert.equal(state.question, 0)
  assert.equal(state.round, 2)
  assert.equal(state.continuing, true)
  assert.equal(state.choices, choices)
  assert.equal(state.firstSpeaker, undefined)
  assert.deepEqual(state.voteResult, { next: 2, keep: 2 })
})
