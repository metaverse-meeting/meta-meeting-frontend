import assert from 'node:assert/strict'
import test from 'node:test'
import { EMPTY_WHISPER, updateWhisper, WHISPER_REQUEST_MS, WHISPER_RETRY_MS } from '../src/chat/whisperDemo.ts'

const peer = { id: 'peer-1', nickname: '참가자' }
const request = { type: 'request', peer, direction: 'outgoing', now: 0, nearby: true } as const

test('whisper requires proximity and an active accepted request before sending', () => {
  assert.equal(updateWhisper(EMPTY_WHISPER, { ...request, nearby: false }).session, undefined)
  const pending = updateWhisper(EMPTY_WHISPER, request)
  assert.equal(pending.session?.phase, 'pending')
  assert.equal(updateWhisper(pending, { type: 'send', text: '메시지', nearby: true }), pending)
  assert.equal(updateWhisper(pending, { type: 'accept', now: WHISPER_REQUEST_MS, nearby: true }).session, undefined)
  const active = updateWhisper(pending, { type: 'accept', now: 10, nearby: true })
  const sent = updateWhisper(active, { type: 'send', text: ' 안녕하세요 ', nearby: true })
  assert.equal(sent.session?.phase, 'active')
  assert.deepEqual(sent.session?.phase === 'active' && sent.session.messages[0], { own: true, text: '안녕하세요' })
  assert.equal(updateWhisper(sent, { type: 'observe', now: 20, nearby: false }).session, undefined)
  assert.equal(updateWhisper(sent, { type: 'end', notice: '종료' }).session, undefined)
})

test('rejection blocks only the same direction and recipient for five minutes', () => {
  const pending = updateWhisper(EMPTY_WHISPER, request)
  const rejected = updateWhisper(pending, { type: 'reject', now: 5, nearby: true })
  assert.equal(updateWhisper(rejected, { ...request, now: WHISPER_RETRY_MS + 4 }).session, undefined)
  assert.equal(updateWhisper(rejected, { ...request, now: WHISPER_RETRY_MS + 5 }).session?.phase, 'pending')
  assert.equal(updateWhisper(rejected, { ...request, direction: 'incoming' }).session?.phase, 'pending')
  const expired = updateWhisper(pending, { type: 'observe', now: WHISPER_REQUEST_MS, nearby: true })
  assert.equal(expired.session, undefined)
  assert.equal(updateWhisper(expired, { ...request, now: WHISPER_REQUEST_MS }).session?.phase, 'pending')
})
