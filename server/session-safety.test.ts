import assert from 'node:assert/strict'
import test from 'node:test'
import { createSafetyLog } from '../src/game/safetyEvents.ts'
import { INITIAL_LOBBY, updateLobby } from '../src/game/groupLobbyDemo.ts'
import { EMPTY_WHISPER, updateWhisper } from '../src/chat/whisperDemo.ts'
import { advanceConnection, CONNECTION_TIMINGS, type ConnectionState } from '../src/game/connectionDemoState.ts'

test('local safety logging keeps only recognized event names and timestamps', () => {
  let now = 0
  const log = createSafetyLog(() => ++now)
  Reflect.apply(log.record, log, ['private message', { contact: 'personal_id' }])
  assert.deepEqual(log.snapshot(), [])
  Reflect.apply(log.record, log, ['report_opened', { contact: 'personal_id' }])
  assert.deepEqual(log.snapshot(), [{ event: 'report_opened', at: 1 }])
  log.record('session_exited')
  assert.equal(log.snapshot()[1].event, 'session_exited')
  for (let n = 0; n < 100; n++) log.record('mic_muted_demo')
  assert.equal(log.snapshot().length, 100)
  assert.equal(log.snapshot()[0].at, 3)
})

test('peer departure and local connection loss remove private whisper content', () => {
  const request = updateWhisper(EMPTY_WHISPER, {
    type: 'request', peer: { id: 'guest', nickname: '가상' }, direction: 'outgoing', nearby: true, now: 0,
  })
  const active = updateWhisper(request, { type: 'accept', nearby: true, now: 1 })
  const sent = updateWhisper(active, { type: 'send', nearby: true, text: 'secret' })
  for (const interrupted of ['self', 'peer'] as const) {
    const ended = updateWhisper(sent, { type: 'observe', now: 2, nearby: false, interrupted })
    assert.equal(ended.session, undefined)
    assert.equal(JSON.stringify(ended).includes('secret'), false)
    assert.match(ended.notice, interrupted === 'self' ? /광장 연결/ : /상대가 광장/)
  }
})

test('a demo cancellation releases waiting seats without charging; a delayed tick cannot start it', () => {
  const waiting = updateLobby(INITIAL_LOBBY, { type: 'join', campus: 'erica', seat: 'women', now: 0 })
  const countdown = updateLobby(waiting, { type: 'tick', now: 3700 })
  const cancelled = updateLobby(countdown, { type: 'cancelDemo', now: 3750 })
  assert.equal(cancelled.session, undefined)
  assert.equal(cancelled.remaining, 3)
  assert.match(cancelled.notice, /그룹이 취소/)
  assert.equal(updateLobby(cancelled, { type: 'tick', now: 8000 }), cancelled)
})

test('interrupted consent cannot release contact before recovery; expired consent stays private', () => {
  const config = { timing: CONNECTION_TIMINGS.standard, candidates: [1], scenario: 'mutual' } as const
  const sent: ConnectionState = { phase: 'consentSent', peer: 1, now: 0, deadlineAt: 60000, submittedAt: 0 }
  const interrupted = advanceConnection({ ...config, candidates: [...config.candidates] }, sent, { type: 'tick', now: 3000, interrupted: true })
  assert.equal(interrupted.phase, 'consentSent')
  assert.equal('contact' in interrupted, false)
  const expired = advanceConnection({ ...config, candidates: [...config.candidates] }, interrupted, { type: 'tick', now: 60000 })
  assert.deepEqual(expired, { phase: 'private', reason: 'timeout' })
  const restored = advanceConnection({ ...config, candidates: [...config.candidates] }, interrupted, { type: 'tick', now: 5000 })
  assert.equal(restored.phase, 'released')
})
