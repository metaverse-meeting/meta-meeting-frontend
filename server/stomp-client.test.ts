import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import type { Client, IMessage, IFrame, IPublishParams, messageCallbackType } from '@stomp/stompjs'
import { createStompMultiplayer } from '../src/metaverse/createStompMultiplayer.ts'
import type { ChatEntry, ConnectionInfo } from '../src/metaverse/createMultiplayer.ts'
import { canStand, LEGACY_PLAZA_GEOMETRY } from '../src/metaverse/plazaMap.ts'
import { DESTINATION, PLAZA_MAP, parseEnvelope } from '../src/metaverse/stompProtocol.ts'

const player = { userId: 2, nickname: '참가자', avatarCode: 'cat' }
const frame = {
  command: 'CONNECTED', headers: {}, body: '', isBinaryBody: false, binaryBody: new Uint8Array(),
} satisfies IFrame
const envelope = (type: string, data: unknown) =>
  JSON.stringify({ type, data, sentAt: '2026-12-04T15:00:00+09:00' })

class FakeClient {
  active = false
  connected = false
  connectHeaders: Client['connectHeaders'] = {}
  beforeConnect: () => void | Promise<void> = () => {}
  onConnect: Client['onConnect'] = () => {}
  onStompError: Client['onStompError'] = () => {}
  onWebSocketClose: Client['onWebSocketClose'] = () => {}
  subscriptions = new Map<string, messageCallbackType>()
  published: IPublishParams[] = []
  activate() { this.active = true }
  async deactivate() {
    this.active = this.connected = false
    this.subscriptions.clear()
  }
  subscribe(destination: string, callback: messageCallbackType) {
    assert.ok(!this.subscriptions.has(destination))
    this.subscriptions.set(destination, callback)
    return { id: destination, unsubscribe: () => { this.subscriptions.delete(destination) } }
  }
  publish(params: IPublishParams) { this.published.push(params) }
  async connect() {
    await this.beforeConnect()
    if (this.active) {
      this.connected = true
      this.onConnect(frame)
    }
  }
  receive(destination: string, type: string, data: unknown) {
    this.subscriptions.get(destination)?.({ body: envelope(type, data) } as IMessage)
  }
}

test('STOMP parsing validates type, timestamps, pose batches, and IDs', () => {
  assert.equal(parseEnvelope('{', 'ENTERED'), null)
  assert.equal(parseEnvelope(envelope('LEFT', { userId: '2' }), 'LEFT'), null)
  assert.equal(parseEnvelope(envelope('LEFT', { userId: 2 }), 'JOINED'), null)
  const poses = { players: [{ userId: 2, x: 642, y: 480, dir: 'UP', moving: false }] }
  assert.deepEqual(parseEnvelope(envelope('POSITIONS', poses), 'POSITIONS')?.data, poses)
  assert.equal(parseEnvelope(envelope('POSITIONS', { players: [{ ...poses.players[0], dir: 'UNKNOWN' }] }), 'POSITIONS'), null)
  assert.equal(parseEnvelope(envelope('ENTERED', { spaceKey: 'plaza', mapCode: PLAZA_MAP, spawn: { x: null, y: 480 } }), 'ENTERED'), null)
  assert.ok(canStand(640, 480, LEGACY_PLAZA_GEOMETRY))
})

test('STOMP authenticates, enters after personal subscriptions, restores a snapshot and stops on replacement', async (t) => {
  let token = 'local-test-token'
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({
    success: true, data: { userId: 1, onboardingCompleted: true, profile: { nickname: '나', avatarCode: 'bear' } }, error: null,
  }))
  const client = new FakeClient()
  const entries: ChatEntry[] = []
  let connection: ConnectionInfo | undefined
  const session = createStompMultiplayer({
    brokerURL: 'ws://localhost/ws', apiURL: 'http://localhost/api/v1', getAccessToken: () => token,
    onConnection: (info) => { connection = info }, onChatEntry: (entry) => entries.push(entry),
  }, client)
  t.after(() => session.destroy())

  await client.connect()
  assert.equal(client.connectHeaders.Authorization, 'Bearer local-test-token')
  assert.equal(fetchMock.mock.calls.length, 1)
  assert.deepEqual([...client.subscriptions.keys()], [DESTINATION.session, DESTINATION.errors, DESTINATION.space])
  assert.deepEqual(client.published[0], { destination: DESTINATION.enter, body: '{}' })
  const entered = { spaceKey: 'plaza', mapCode: PLAZA_MAP, spawn: { x: 640, y: 480 } }
  client.receive(DESTINATION.space, 'ENTERED', entered)
  client.receive(DESTINATION.space, 'ENTERED', entered)
  assert.equal(client.subscriptions.size, 6)
  const peer = { ...player, x: 644, y: 480, dir: 'LEFT' }
  client.receive(DESTINATION.presence, 'SNAPSHOT', { players: [peer] })
  assert.equal(connection?.count, 2)
  assert.equal(session.getWorld().self?.id, '1')
  assert.equal(session.getWorld().peers.get('2')?.facing, 'left')
  client.receive(DESTINATION.positions, 'POSITIONS', { players: [{ userId: 2, x: 645, y: 480, dir: 'RIGHT', moving: true }] })
  assert.equal(session.getWorld().peers.get('2')?.moving, true)

  session.setPosition(644, 480, 'right', true)
  await delay(150)
  session.setPosition(644, 480, 'right', false)
  await delay(150)
  assert.deepEqual(client.published.filter((event) => event.destination === DESTINATION.move).map((event) => JSON.parse(event.body!)), [
    { x: 644, y: 480, dir: 'RIGHT', moving: true }, { x: 644, y: 480, dir: 'RIGHT', moving: false },
  ])
  assert.equal(await session.sendChat(' 안녕하세요 '), 'published')
  assert.deepEqual(JSON.parse(client.published.at(-1)?.body ?? '{}'), { content: '안녕하세요' })
  assert.equal(entries.length, 0)
  client.receive(DESTINATION.chat, 'SPACE_MESSAGE', { userId: 1, nickname: '나', content: '안녕하세요' })
  assert.equal(entries[0]?.kind === 'message' && entries[0].own, true)
  client.receive(DESTINATION.errors, 'ERROR', { code: 'CHAT_RATE_LIMITED', message: '메시지 제한' })
  assert.equal(connection?.message, '채팅 전송 횟수가 제한됐습니다.')
  client.receive(DESTINATION.errors, 'ERROR', { code: 'FORBIDDEN', message: 'raw internal detail' })
  assert.match(connection?.message ?? '', /접근 권한/)
  assert.equal(connection?.message?.includes('raw internal detail'), false)
  client.receive(DESTINATION.presence, 'LEFT', { userId: 2 })
  assert.equal(connection?.count, 1)
  client.receive(DESTINATION.presence, 'JOINED', peer)
  assert.equal(connection?.count, 2)

  const stale = client.subscriptions.get(DESTINATION.presence)
  client.connected = false
  client.subscriptions.clear()
  client.onWebSocketClose({} as CloseEvent)
  assert.equal(await session.sendChat('오프라인'), 'disconnected')
  token = 'rotated-test-token'
  await client.connect()
  assert.equal(client.connectHeaders.Authorization, 'Bearer rotated-test-token')
  client.receive(DESTINATION.space, 'ENTERED', entered)
  client.receive(DESTINATION.presence, 'SNAPSHOT', { players: [] })
  stale?.({ body: envelope('SNAPSHOT', { players: [peer] }) } as IMessage)
  assert.equal(session.getWorld().peers.size, 0)
  client.receive(DESTINATION.session, 'SESSION_REPLACED', { reason: '다른 탭에서 접속했습니다.' })
  session.reconnect()
  assert.equal(client.active, false)
  assert.equal(client.subscriptions.size, 0)
  assert.equal(connection?.status, 'disconnected')
  assert.equal(connection?.action, 'session-replaced')
})

test('STOMP permission failure preserves an empty world and requests credential review', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('raw private error', { status: 403 }))
  const client = new FakeClient()
  let connection: ConnectionInfo | undefined
  const session = createStompMultiplayer({
    brokerURL: 'ws://localhost/ws', apiURL: 'http://localhost/api/v1', getAccessToken: () => 'local-test-token',
    onConnection: (info) => { connection = info }, onChatEntry: () => {},
  }, client)
  t.after(() => session.destroy())

  await client.connect()
  assert.equal(connection?.status, 'disconnected')
  assert.equal(connection?.action, 'check-token')
  assert.match(connection?.message ?? '', /접근 권한/)
  assert.equal(session.getWorld().self, null)
  assert.deepEqual(client.published, [])
  session.reconnect()
  assert.equal(client.active, false)
})
