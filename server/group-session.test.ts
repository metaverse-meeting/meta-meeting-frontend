import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceGroup, GROUP_TIMINGS, isRoundEnding, startGroupSession, TALK_ROUNDS } from '../src/game/groupSessionDemo.ts'

const timing = GROUP_TIMINGS.standard

test('intro, private A/B selection updates, and three five-minute rounds use stable deadlines', () => {
  let state = startGroupSession(10, timing)
  assert.equal(state.deadlineAt - state.time, 120_000)
  state = advanceGroup(timing, state, { type: 'tick', now: state.deadlineAt })
  const speakers = new Set<number>()
  for (let round = 1; round <= TALK_ROUNDS; round++) {
    assert.equal(state.phase, 'select')
    assert.equal(state.deadlineAt - state.time, 15_000)
    for (const choice of ['A', 'skip', 'B'] as const) {
      state = advanceGroup(timing, state, { type: 'choose', choice, now: state.time + 1 })
      assert.equal(state.ownChoice, choice)
      assert.equal(state.choices, undefined)
      assert.equal(state.phase, 'select')
    }
    const selectionDeadline = state.deadlineAt
    assert.equal(advanceGroup(timing, state, { type: 'choose', choice: 'A', now: selectionDeadline }), state)
    state = advanceGroup(timing, state, { type: 'tick', now: selectionDeadline + 100 })
    assert.equal(state.deadlineAt, selectionDeadline + 300_000)
    assert.equal(state.phase, 'talk')
    assert.equal(state.round, round)
    assert.equal(state.question, round - 1)
    assert.equal(state.choices?.[0], 'B')
    speakers.add(state.firstSpeaker!)
    const end = state.deadlineAt
    const opens = end - 30_000
    assert.equal(isRoundEnding(timing, state, opens - 1), false)
    assert.equal(isRoundEnding(timing, state, opens), true)
    assert.equal(advanceGroup(timing, state, { type: 'vote', vote: 'next', now: opens - 1 }), state)
    const voted = advanceGroup(timing, state, { type: 'vote', vote: 'next', now: opens })
    if (round === TALK_ROUNDS) {
      assert.equal(voted, state)
    } else {
      assert.equal(voted.ownVote, 'next')
      assert.equal(voted.phase, 'talk')
      assert.equal(voted.deadlineAt, end)
      assert.equal(advanceGroup(timing, voted, { type: 'vote', vote: 'continue', now: end - 1 }), voted)
    }
    state = advanceGroup(timing, voted, { type: 'tick', now: end })
    if (round < TALK_ROUNDS) assert.deepEqual(state.voteResult, { next: 3, keep: 1 })
  }
  assert.equal(speakers.size, TALK_ROUNDS)
  assert.equal(state.phase, 'finished')
  assert.equal(advanceGroup(timing, state, { type: 'tick', now: state.time + 100 }), state)
})

test('quick duration, timeout skip, tie and continue majority preserve the same question and do not assign a new speaker', () => {
  const quick = GROUP_TIMINGS.quick
  let state = startGroupSession(0, quick)
  assert.equal(state.deadlineAt, 12_000)
  state = advanceGroup(quick, state, { type: 'tick', now: 20_000 })
  assert.equal(state.choices?.[0], 'skip')
  assert.equal(state.deadlineAt, 44_000)
  assert.equal(isRoundEnding(quick, state, 31_999), false)
  assert.equal(isRoundEnding(quick, state, 32_000), true)
  const choices = state.choices
  const tied = advanceGroup(quick, state, { type: 'vote', vote: 'continue', now: 32_000 })
  const continued = advanceGroup(quick, tied, { type: 'tick', now: 44_000 })
  const noResponse = advanceGroup(quick, state, { type: 'tick', now: 44_000 })
  assert.deepEqual(noResponse, continued)
  assert.deepEqual(continued.voteResult, { next: 2, keep: 2 })
  state = advanceGroup(quick, continued, { type: 'vote', vote: 'continue', now: 56_000 })
  state = advanceGroup(quick, state, { type: 'tick', now: 68_000 })
  assert.deepEqual(state.voteResult, { next: 1, keep: 3 })
  assert.equal(state.question, 0)
  assert.equal(state.round, 3)
  assert.equal(state.continuing, true)
  assert.equal(state.choices, choices)
  assert.equal(state.firstSpeaker, undefined)
  assert.equal(state.deadlineAt, 92_000)
})
