import assert from 'node:assert/strict'
import test from 'node:test'
import { INITIAL_LOBBY, readLobby, updateLobby } from '../src/game/groupLobbyDemo.ts'

const join = { type: 'join', campus: 'erica', seat: 'men', now: 100 } as const

test('lobby fills two seats per group, starts once, and consumes one attempt', () => {
  const waiting = updateLobby(INITIAL_LOBBY, join)
  assert.equal(readLobby(waiting, 'erica').count, 1)
  assert.equal(readLobby(waiting, 'erica').seats.find(({ guest }) => guest)?.type, 'men')
  assert.equal(updateLobby(waiting, join), waiting)
  const countdown = updateLobby(waiting, { type: 'tick', now: 3700 })
  assert.equal(readLobby(countdown, 'erica').phase, 'countdown')
  assert.equal(readLobby(countdown, 'erica').seconds, 3)
  for (const type of ['women', 'men']) {
    const occupied = readLobby(countdown, 'erica').seats.filter((seat) => seat.type === type && seat.guest)
    assert.equal(occupied.length, 2)
    for (const { guest } of occupied) assert.deepEqual(Object.keys(guest!).sort(), ['avatar', 'nickname'])
  }
  assert.equal(countdown.remaining, 3)
  const started = updateLobby(countdown, { type: 'tick', now: 6700 })
  assert.equal(readLobby(started, 'erica').phase, 'started')
  assert.equal(started.remaining, 2)
  assert.equal(updateLobby(started, { type: 'tick', now: 7000 }), started)
  assert.equal(updateLobby(started, { type: 'leave', now: started.now }).remaining, 2)
})

test('cancelling during waiting or countdown releases every seat without charging', () => {
  for (const now of [500, 4000]) {
    const state = updateLobby(updateLobby(INITIAL_LOBBY, join), { type: 'tick', now })
    const cancelled = updateLobby(state, { type: 'leave', now })
    assert.equal(cancelled.remaining, 3)
    assert.equal(readLobby(cancelled, 'erica').count, 0)
    assert.match(cancelled.notice, /차감되지/)
    assert.equal(updateLobby(cancelled, { type: 'tick', now: 8000 }), cancelled)
  }
})

test('blocked venues and exhausted quota cannot create a session', () => {
  for (const [campus, status] of [['kangnam', 'closed'], ['smu', 'running'], ['hufs', 'full']] as const) {
    assert.equal(readLobby(INITIAL_LOBBY, campus).status, status)
    assert.equal(updateLobby(INITIAL_LOBBY, { ...join, campus }), INITIAL_LOBBY)
  }
  let state = INITIAL_LOBBY
  for (let i = 0; i < 3; i++) {
    const now = i * 8000
    state = updateLobby(state, { ...join, now })
    state = updateLobby(state, { type: 'tick', now: now + 7000 })
    state = updateLobby(state, { type: 'leave', now: state.now })
  }
  assert.equal(state.remaining, 0)
  assert.equal(readLobby(state, 'erica').canJoin, false)
  assert.equal(updateLobby(state, { ...join, now: 25000 }), state)
})

test('a guest leaving during countdown restores waiting and invalidates the old start time', () => {
  let state = updateLobby(updateLobby(INITIAL_LOBBY, join), { type: 'tick', now: 6500 })
  assert.equal(readLobby(state, 'erica').phase, 'countdown')
  state = updateLobby(state, { type: 'guestLeftDemo', now: 6500 })
  assert.equal(readLobby(state, 'erica').count, 3)
  assert.equal(readLobby(state, 'erica').waitingSeconds, 6)
  assert.equal(readLobby(state, 'erica').phase, 'waiting')
  state = updateLobby(state, { type: 'tick', now: 6700 })
  assert.equal(readLobby(state, 'erica').phase, 'waiting')
  assert.equal(state.remaining, 3)
  state = updateLobby(state, { type: 'tick', now: 7700 })
  assert.equal(readLobby(state, 'erica').seconds, 3)
  state = updateLobby(state, { type: 'tick', now: 10700 })
  assert.equal(readLobby(state, 'erica').phase, 'started')
  assert.equal(state.remaining, 2)
})

test('waiting cancellation and departure share the deadline even when the tick is late', () => {
  const waiting = updateLobby(INITIAL_LOBBY, join)
  const countdown = updateLobby(waiting, { type: 'tick', now: 6500 })
  const deadline = 6700
  for (const type of ['leave', 'cancelWaiting', 'cancelDemo'] as const) {
    const early = updateLobby(countdown, { type, now: deadline - 1 })
    assert.equal(early.session, undefined)
    assert.equal(early.remaining, 3)
    assert.equal(updateLobby(early, { type: 'tick', now: deadline + 150 }), early)

    for (const now of [deadline, deadline + 1]) {
      const action = { type, now }
      const late = updateLobby(countdown, action)
      const tickFirst = updateLobby(updateLobby(countdown, { type: 'tick', now }), action)
      assert.deepEqual(late, tickFirst)
      assert.equal(late.remaining, 2)
      assert.equal(readLobby(late, 'erica').phase, type === 'leave' ? 'idle' : 'started')
      assert.equal(updateLobby(late, { type: 'tick', now: now + 150 }), late)
    }
  }
})

test('guest departure uses event time before the first countdown tick and settles an expired start', () => {
  const waiting = updateLobby(INITIAL_LOBBY, join)
  assert.equal(readLobby(waiting, 'erica').phase, 'waiting')
  const early = updateLobby(waiting, { type: 'guestLeftDemo', now: 6699 })
  assert.equal(readLobby(early, 'erica').phase, 'waiting')
  assert.equal(early.remaining, 3)
  const tickAtOldDeadline = updateLobby(early, { type: 'tick', now: 6700 })
  assert.equal(tickAtOldDeadline.remaining, 3)
  assert.equal(readLobby(tickAtOldDeadline, 'erica').count, 3)

  for (const now of [6700, 6701]) {
    const late = updateLobby(waiting, { type: 'guestLeftDemo', now })
    assert.equal(readLobby(late, 'erica').phase, 'started')
    assert.equal(late.remaining, 2)
    assert.equal(updateLobby(late, { type: 'guestLeftDemo', now: now + 1 }), late)
  }
})

test('returning to plaza clears the first campus queue before joining another campus', () => {
  const waiting = updateLobby(INITIAL_LOBBY, join)
  for (const [now, expected] of [[6699, 3], [6700, 2]]) {
    const departed = updateLobby(waiting, { type: 'leave', now })
    const next = updateLobby(departed, { ...join, campus: 'inu', now: now + 1 })
    assert.equal(readLobby(next, 'erica').phase, 'idle')
    assert.equal(readLobby(next, 'inu').phase, 'waiting')
    assert.equal(next.remaining, expected)
  }
})
