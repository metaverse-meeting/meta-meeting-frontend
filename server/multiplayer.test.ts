import { SPACES, findInteraction, getDesignCampus } from '../src/metaverse/spaces.ts'
import { placeLabel } from '../src/metaverse/labelPlacement.ts'
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { io, type Socket } from 'socket.io-client'
import { createMultiplayer, type ChatEntry, type ConnectionInfo } from '../src/metaverse/createMultiplayer.ts'
import {
  CHAT_MAX_LENGTH, CHAT_SEND_INTERVAL_MS, SERVER_MOVE_INTERVAL_MS,
  type ChatResult, type ClientEvents, type PlayerPose, type ServerEvents, type SessionInit,
} from '../src/metaverse/prototypeProtocol.ts'
import {
  FOOT_RADIUS, MAX_X, MIN_X, MIN_Y, OBSTACLES, START_POSITIONS, canStand, moveOnPlaza,
} from '../src/metaverse/plazaMap.ts'

async function waitFor(check: () => boolean, description: string) {
  for (let attempt = 0; attempt < 250; attempt++) {
    if (check()) return
    await delay(20)
  }
  assert.fail(description)
}

async function startServer(t: { after: (cleanup: () => void) => void }, port = 0) {
  const child = spawn(process.execPath, ['server/index.ts'], {
    env: { ...process.env, PROTOTYPE_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => child.kill())
  const [message] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  const url = String(message).trim().split(' ').at(-1)
  assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+$/)
  return { child, url: url! }
}

async function stopServer(child: ChildProcess) {
  const exit = once(child, 'exit')
  child.kill()
  await exit
}

test('two sessions exchange final coordinates and resync after leave and server restart', { timeout: 20000 }, async (t) => {
  const { child, url } = await startServer(t)
  const connection = new Map<string, ConnectionInfo>()
  const client = (key: string) => {
    const session = createMultiplayer(url, (info) => connection.set(key, info))
    t.after(() => session.destroy())
    return session
  }
  const first = client('first')
  await waitFor(() => connection.get('first')?.count === 1, 'first user init')
  const second = client('second')
  await waitFor(() => connection.get('first')?.count === 2 &&
    connection.get('second')?.count === 2, 'join and existing users snapshot')

  const a = first.getWorld().self!
  const b = second.getWorld().self!
  assert.notEqual(a.id, b.id)
  assert.notEqual(a.nickname, b.nickname)
  assert.notEqual(a.color, b.color)
  assert.deepEqual(second.getWorld().peers.get(a.id), a)
  assert.deepEqual(first.getWorld().peers.get(b.id), b)

  first.setPosition(MIN_X, 936)
  second.setPosition(MAX_X, 936)
  first.setPosition(900.25, 936.75, 'left')
  await waitFor(() => second.getWorld().peers.get(a.id)?.x === 900.25 &&
    first.getWorld().peers.get(b.id)?.x === MAX_X, 'bidirectional final positions')
  assert.equal(second.getWorld().peers.get(a.id)?.y, 936.75)
  assert.equal(second.getWorld().peers.get(a.id)?.facing, 'left')
  assert.equal(first.getWorld().peers.get(b.id)?.y, 936)

  second.destroy()
  await waitFor(() => connection.get('first')?.count === 1, 'leave count')
  assert.equal(first.getWorld().peers.size, 0)
  const refreshed = client('refreshed')
  await waitFor(() => connection.get('refreshed')?.count === 2, 'refresh snapshot')
  assert.notEqual(refreshed.getWorld().self?.id, b.id)
  assert.equal(refreshed.getWorld().peers.get(a.id)?.x, 900.25)

  await stopServer(child)
  await waitFor(() => first.getWorld().self === null && refreshed.getWorld().self === null,
    'disconnected sessions cleared')
  assert.equal(first.getWorld().peers.size, 0)
  assert.equal(connection.get('first')?.count, 0)
  assert.equal(await first.sendChat('오프라인 메시지'), 'disconnected')
  await startServer(t, Number(new URL(url).port))
  await waitFor(() => connection.get('first')?.count === 2 &&
    connection.get('refreshed')?.count === 2, 'automatic reconnection and snapshot')
  assert.notEqual(first.getWorld().self?.id, a.id)
  assert.deepEqual([...first.getWorld().peers.keys()], [refreshed.getWorld().self?.id])
  refreshed.setPosition(900, 303)
  await waitFor(() => first.getWorld().peers.get(refreshed.getWorld().self!.id)?.x === 900,
    'movement after reconnect')
})

test('shared chat delivers Korean text with server identity and presence notices', { timeout: 10000 }, async (t) => {
  const { url } = await startServer(t)
  const firstEntries: ChatEntry[] = []
  const secondEntries: ChatEntry[] = []
  const first = createMultiplayer(url, () => {}, (entry) => firstEntries.push(entry))
  t.after(() => first.destroy())
  await waitFor(() => first.getWorld().self !== null, 'first chat session')
  const second = createMultiplayer(url, () => {}, (entry) => secondEntries.push(entry))
  t.after(() => second.destroy())
  await waitFor(() => second.getWorld().self !== null && firstEntries.some((entry) => entry.kind === 'join'),
    'second chat session and join notice')
  assert.equal(await first.sendChat('   '), 'invalid')
  assert.equal(await first.sendChat('가'.repeat(CHAT_MAX_LENGTH + 1)), 'invalid')
  assert.equal(await first.sendChat('  안녕하세요  '), 'sent')
  assert.equal(await second.sendChat('반가워요'), 'sent')
  await waitFor(() => firstEntries.filter((entry) => entry.kind === 'message').length === 2 &&
    secondEntries.filter((entry) => entry.kind === 'message').length === 2, 'messages on both clients')

  for (const [entries, own] of [[firstEntries, true], [secondEntries, false]] as const) {
    const message = entries.find((entry) => entry.kind === 'message' && entry.text === '안녕하세요')
    assert.ok(message?.kind === 'message')
    assert.equal(message.own, own)
    assert.equal(message.nickname, first.getWorld().self?.nickname)
  }

  const nickname = second.getWorld().self?.nickname
  second.destroy()
  await waitFor(() => firstEntries.some((entry) => entry.kind === 'leave' && entry.nickname === nickname),
    'leave notice with nickname')
})

test('chat rejects invalid payloads and rapid sends and ignores claimed sender', { timeout: 10000 }, async (t) => {
  const { url } = await startServer(t)
  const raw: Socket<ServerEvents, {
    'chat:send': (payload: unknown, acknowledge: (result: ChatResult) => void) => void
  }> = io(url)
  t.after(() => raw.disconnect())
  const init = await new Promise<SessionInit>((resolve) => raw.once('session:init', resolve))
  const messages: ChatEntry[] = []
  const observer = createMultiplayer(url, () => {}, (entry) => messages.push(entry))
  t.after(() => observer.destroy())
  await waitFor(() => observer.getWorld().self !== null, 'chat observer connected')

  const send = (payload: unknown) => raw.timeout(1000).emitWithAck('chat:send', payload)
  for (const payload of [null, { text: 123 }, { text: ' ' }, { text: '가'.repeat(CHAT_MAX_LENGTH + 1) }]) {
    assert.equal(await send(payload), 'invalid')
    await delay(CHAT_SEND_INTERVAL_MS + 25)
  }
  const valid = send({ text: '정상 메시지', senderId: observer.getWorld().self?.id, nickname: '가짜' })
  const rapid = send({ text: '빠른 재전송' })
  assert.deepEqual(await Promise.all([valid, rapid]), ['sent', 'rate-limited'])
  await waitFor(() => messages.some((entry) => entry.kind === 'message'), 'valid chat received')
  assert.equal(messages.length, 1)
  const [message] = messages
  assert.ok(message.kind === 'message')
  assert.equal(message.senderId, init.self.id)
  assert.equal(message.nickname, init.self.nickname)
  assert.equal(message.text, '정상 메시지')
})

test('server validates movement bounds and rate and binds updates to sender', { timeout: 10000 }, async (t) => {
  const { url } = await startServer(t)
  const raw: Socket<ServerEvents, ClientEvents> = io(url)
  t.after(() => raw.disconnect())
  const init = await new Promise<SessionInit>((resolve) => raw.once('session:init', resolve))
  const observer = createMultiplayer(url, () => {})
  t.after(() => observer.destroy())
  await waitFor(() => observer.getWorld().peers.has(init.self.id), 'observer sees raw client')
  const send = (pose: PlayerPose) =>
    raw.timeout(1000).emitWithAck('player:move', pose)
  assert.ok(canStand(init.self.x, init.self.y))
  assert.equal(await send({ x: MIN_X - 1, y: MIN_Y, facing: 'down' }), false)
  await delay(SERVER_MOVE_INTERVAL_MS + 15)
  assert.equal(await send({ x: 1408, y: 936, facing: 'down' }), false)
  await delay(SERVER_MOVE_INTERVAL_MS + 15)
  assert.equal(await send({ x: Number.NaN, y: MIN_Y, facing: 'down' }), false)
  await delay(SERVER_MOVE_INTERVAL_MS + 15)
  const position = { id: observer.getWorld().self!.id, x: MIN_X, y: 936, facing: 'left' } as const
  const valid = send(position)
  const burst = send({ x: MAX_X, y: 936, facing: 'right' })
  assert.deepEqual(await Promise.all([valid, burst]), [true, false])
  await waitFor(() => observer.getWorld().peers.get(init.self.id)?.x === MIN_X, 'sender moved')
  assert.notEqual(observer.getWorld().self?.x, MIN_X)
})

test('nickname placement avoids fixed map names and clamps at edges', () => {
  const bounds = { width: 240, height: 170 }
  const portal = Object.freeze({ x: 80, y: 40, width: 100, height: 20 })
  const first = placeLabel(portal, bounds, [portal], -1)
  assert.equal(first.y, 17)
  assert.ok(first.y + first.height < portal.y)
  const second = placeLabel({ ...portal, x: 204 }, bounds, [portal, first], 1)
  assert.equal(second.x + second.width, bounds.width)
  assert.ok(second.y >= portal.y + portal.height)
})

test('all university portals have reachable interaction points and return to plaza', () => {
  const gates = SPACES.plaza.interactions
  assert.equal(gates.length, 7)
  assert.equal(new Set(gates.map((gate) => gate.id)).size, 7)
  for (const gate of gates) {
    assert.equal(gate.kind, 'portal')
    if (gate.kind !== 'portal') continue
    assert.ok(canStand(gate.x, gate.y, SPACES.plaza), gate.id)
    assert.equal(findInteraction(gates, gate), gate)
    const campus = SPACES[gate.destination]
    assert.ok(canStand(campus.spawn.x, campus.spawn.y, campus))
    assert.ok(campus.interactions.some((target) => target.kind === 'portal' && target.destination === 'plaza'))
    for (const target of campus.interactions) {
      assert.ok(canStand(target.x, target.y, campus))
      assert.equal(findInteraction(campus.interactions, target), target)
    }
    assert.equal(findInteraction(campus.interactions, campus.spawn), undefined)
    assert.equal(moveOnPlaza({ x: 480, y: 160 }, 0, -100, campus).y, 152)
  }
})

test('designed campus spawns and interaction points stay on the Figma walkway', () => {
  for (const portal of SPACES.plaza.interactions) {
    if (portal.kind !== 'portal' || portal.destination === 'plaza') continue
    const campus = getDesignCampus(portal.destination)
    assert.deepEqual([campus.width, campus.height], [1440, 810])
    assert.ok(canStand(campus.spawn.x, campus.spawn.y, campus))
    assert.equal(campus.interactions.length, 1)
    const [exit] = campus.interactions
    assert.equal(exit.kind, 'portal')
    assert.ok(exit.kind === 'portal' && exit.destination === 'plaza')
    const reachable = moveOnPlaza(campus.spawn, 0, exit.y - campus.spawn.y, campus)
    assert.equal(findInteraction(campus.interactions, reachable), exit)
    assert.equal(canStand(80, 700, campus), false)
    assert.equal(canStand(1360, 700, campus), false)
    const top = moveOnPlaza(campus.spawn, 0, -600, campus)
    assert.ok(top.y >= 546 + FOOT_RADIUS && top.y < 546 + FOOT_RADIUS + 4)
  }
})

test('the plaza spawn reaches all seven portals without crossing scenery', () => {
  const start = START_POSITIONS[0]
  const queue = [start]
  const visited = new Set([start.x + ':' + start.y])
  const reached = new Set<string>()
  const step = 16
  for (let i = 0; i < queue.length && reached.size < 7; i++) {
    const p = queue[i]
    const target = findInteraction(SPACES.plaza.interactions, p)
    if (target) reached.add(target.id)
    for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
      const x = p.x + dx
      const y = p.y + dy
      const key = x + ':' + y
      if (visited.has(key)) continue
      visited.add(key)
      const end = moveOnPlaza(p, dx, dy)
      if (end.x === x && end.y === y) queue.push({ x, y })
    }
  }
  assert.deepEqual([...reached].sort(), SPACES.plaza.interactions.map(({ id }) => id).sort())
})

test('plaza spawn points, obstacle footprints and axis sliding use shared geometry', () => {
  assert.ok(START_POSITIONS.every(({ x, y }) => canStand(x, y)))
  for (const { x, y, width, height } of OBSTACLES) {
    assert.equal(canStand(x + width / 2, y + height / 2), false)
  }
  assert.equal(canStand(1408, 936), false, 'fountain pool')
  assert.deepEqual(moveOnPlaza({ x: 1408, y: 1136 }, 0, -52), { x: 1408, y: 1108 })
  assert.deepEqual(moveOnPlaza({ x: 922, y: 20 }, 0, -100), { x: 922, y: MIN_Y })
  assert.deepEqual(moveOnPlaza({ x: 20, y: 936 }, -100, 0), { x: MIN_X, y: 936 })
  const slide = moveOnPlaza({ x: 850, y: 350 }, -100, 48)
  assert.ok(slide.x >= 829)
  assert.ok(Math.abs(slide.y - 398) < 1e-6)
})
