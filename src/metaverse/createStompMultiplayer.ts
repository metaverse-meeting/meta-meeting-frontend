import { Client } from '@stomp/stompjs'
import type { ChatEntry, ConnectionInfo, Multiplayer, World } from './createMultiplayer.ts'
import { canStand, LEGACY_PLAZA_GEOMETRY } from './plazaMap.ts'
import { POSITION_SEND_INTERVAL_MS, readChatText, type Player, type Position } from './prototypeProtocol.ts'
import {
  DESTINATION, PLAZA, PLAZA_MAP, TO_DIR, parseEnvelope, readIdentity, toFacing, type Identity,
} from './stompProtocol.ts'

type StompClient = Pick<Client, 'active' | 'connected' | 'connectHeaders' | 'beforeConnect' | 'onConnect' |
  'onStompError' | 'onWebSocketClose' | 'activate' | 'deactivate' | 'subscribe' | 'publish'>
type Options = {
  brokerURL: string
  apiURL: string
  getAccessToken: () => string | undefined
  onConnection: (info: ConnectionInfo) => void
  onChatEntry: (entry: ChatEntry) => void
}

const COLORS = ['#2563eb', '#b91c1c', '#047857', '#7e22ce', '#a16207', '#0e7490']
const RECONNECT_MS = 2500

function playerOf(person: Identity & Position): Player {
  return {
    id: String(person.userId), nickname: person.nickname, x: person.x, y: person.y, facing: 'down',
    color: COLORS[person.userId % COLORS.length],
  }
}

// 인증된 광장 세션과 STOMP 구독 수명 주기
export function createStompMultiplayer(options: Options, client: StompClient = new Client({
  brokerURL: options.brokerURL, reconnectDelay: RECONNECT_MS, connectionTimeout: 8000,
})): Multiplayer {
  let world: World = { self: null, peers: new Map() }
  let identity: Identity | null = null
  let local: Player | null = null
  let generation = 0
  let sequence = 0
  let stopped = false
  let desired = true
  let latest: (Position & { dir: string; moving: boolean }) | undefined
  let lastPublished = ''
  let lastPublishAt = -Infinity
  let joinTimeout: ReturnType<typeof setTimeout> | undefined
  let authRetry: ReturnType<typeof setTimeout> | undefined

  function report(status: ConnectionInfo['status'], message?: string, action?: ConnectionInfo['action']) {
    options.onConnection({ status, count: world.self ? world.peers.size + 1 : 0, message, action })
  }

  function clearWorld() {
    clearTimeout(joinTimeout)
    world = { self: null, peers: new Map() }
    local = null
    latest = undefined
    lastPublished = ''
  }

  function stop(message: string, action?: ConnectionInfo['action']) {
    stopped = action !== 'retry'
    desired = false
    generation++
    clearWorld()
    report('disconnected', message, action)
    void client.deactivate()
  }

  function retryProfile(attempt: number) {
    if (attempt !== generation) return
    report('disconnected', '계정 정보 서버에 다시 연결합니다.')
    void client.deactivate().then(() => {
      if (desired && attempt === generation) {
        authRetry = setTimeout(() => client.activate(), RECONNECT_MS)
      }
    })
  }

  client.beforeConnect = async () => {
    const attempt = ++generation
    const token = options.getAccessToken()?.trim()
    identity = null
    report('connecting')
    if (!token) {
      stop('온보딩을 완료한 계정의 Access Token이 필요합니다.', 'check-token')
      return
    }
    try {
      const headers = { Authorization: `Bearer ${token}` }
      const response = await fetch(`${options.apiURL.replace(/\/$/, '')}/users/me`, {
        headers, signal: AbortSignal.timeout(5000), cache: 'no-store',
      })
      if (response.status >= 500 || response.status === 429) {
        retryProfile(attempt)
        return
      }
      if (attempt !== generation) return
      if (response.status === 401 || response.status === 403) {
        stop(response.status === 401 ? '인증이 만료됐거나 유효하지 않습니다. 토큰을 확인해 주세요.' : '광장 접근 권한을 확인해 주세요.', 'check-token')
        return
      }
      const profile = response.ok ? readIdentity(await response.json()) : null
      if (attempt !== generation) return
      if (!profile) {
        stop('계정 정보나 온보딩 상태를 확인할 수 없습니다. Access Token을 확인해 주세요.', 'check-token')
        return
      }
      identity = profile
      client.connectHeaders = headers
    } catch {
      retryProfile(attempt)
    }
  }

  client.onConnect = () => {
    if (!desired || !identity) return
    const current = ++generation
    const profile = identity
    clearWorld()
    const subscribe = (destination: string, receive: (body: string) => void) =>
      client.subscribe(destination, ({ body }) => {
        if (current === generation) receive(body)
      })
    subscribe(DESTINATION.session, (body) => {
      const event = parseEnvelope(body, 'SESSION_REPLACED')
      if (event) stop('다른 탭에서 접속해 현재 세션이 종료됐습니다.', 'session-replaced')
    })
    subscribe(DESTINATION.errors, (body) => {
      const event = parseEnvelope(body, 'ERROR')
      if (!event) return
      const message = event.data.code === 'CHAT_RATE_LIMITED' ? '채팅 전송 횟수가 제한됐습니다.' :
        event.data.code === 'MOVE_RATE_LIMITED' ? '이동 전송 횟수가 제한됐습니다.' :
          '요청을 처리할 수 없습니다. 연결 상태와 접근 권한을 확인해 주세요.'
      report(world.self ? 'connected' : 'connecting', message)
    })
    subscribe(DESTINATION.space, (body) => {
      const entered = parseEnvelope(body, 'ENTERED')?.data
      if (!entered || local || entered.spaceKey !== PLAZA) return
      if (entered.mapCode !== PLAZA_MAP || !canStand(entered.spawn.x, entered.spawn.y, LEGACY_PLAZA_GEOMETRY)) {
        stop('서버의 광장 맵 코드 또는 시작 좌표가 프론트엔드 맵과 맞지 않습니다.')
        return
      }
      local = playerOf({ ...profile, ...entered.spawn })
      lastPublished = JSON.stringify({ ...entered.spawn, dir: 'DOWN', moving: false })
      subscribe(DESTINATION.presence, (message) => {
        const snapshot = parseEnvelope(message, 'SNAPSHOT')?.data
        if (snapshot && local) {
          const peers = new Map<string, Player>()
          for (const person of snapshot.players) {
            if (person.userId !== profile.userId) {
              const player = { ...playerOf(person), facing: toFacing(person.dir), moving: false }
              peers.set(player.id, player)
            }
          }
          if (world.self === null) clearTimeout(joinTimeout)
          world = { self: local, peers }
          report('connected')
          return
        }
        if (!world.self) return
        const joined = parseEnvelope(message, 'JOINED')?.data
        const left = parseEnvelope(message, 'LEFT')?.data
        const peers = new Map(world.peers)
        if (joined && joined.userId !== profile.userId && !peers.has(String(joined.userId))) {
          const player = playerOf(joined)
          peers.set(player.id, player)
          options.onChatEntry({ kind: 'join', id: `presence:${++sequence}`, nickname: player.nickname })
        } else if (left) {
          const player = peers.get(String(left.userId))
          if (!player) return
          peers.delete(player.id)
          options.onChatEntry({ kind: 'leave', id: `presence:${++sequence}`, nickname: player.nickname })
        } else return
        world = { ...world, peers }
        report('connected')
      })
      subscribe(DESTINATION.positions, (message) => {
        const updates = parseEnvelope(message, 'POSITIONS')?.data
        if (!world.self || !updates) return
        const peers = new Map(world.peers)
        for (const update of updates.players) {
          const key = String(update.userId)
          const player = peers.get(key)
          if (player) peers.set(key, {
            ...player, x: update.x, y: update.y, facing: toFacing(update.dir), moving: update.moving,
          })
        }
        world = { ...world, peers }
      })
      subscribe(DESTINATION.chat, (message) => {
        const chat = parseEnvelope(message, 'SPACE_MESSAGE')?.data
        if (!world.self || !chat) return
        options.onChatEntry({
          kind: 'message', id: `chat:${++sequence}`, senderId: String(chat.userId),
          own: chat.userId === profile.userId, nickname: chat.nickname, text: chat.content,
        })
      })
    })
    joinTimeout = setTimeout(() => stop('광장 입장 또는 사용자 목록 응답을 받지 못했습니다.', 'retry'), 8000)
    client.publish({ destination: DESTINATION.enter, body: '{}' })
  }

  client.onStompError = () => stop('STOMP 연결이 거부되었습니다. 인증과 구독 권한을 확인해 주세요.', 'check-token')
  client.onWebSocketClose = () => {
    generation++
    clearWorld()
    if (desired) report('disconnected', '실시간 연결을 다시 시도합니다.', 'retry')
  }

  const timer = setInterval(() => {
    if (!world.self || !client.connected || !latest) return
    const body = JSON.stringify(latest)
    const now = performance.now()
    if (body === lastPublished || now - lastPublishAt < POSITION_SEND_INTERVAL_MS) return
    try {
      client.publish({ destination: DESTINATION.move, body })
      lastPublished = body
      lastPublishAt = now
    } catch {
      // 다음 전송 주기의 최신 좌표 사용
    }
  }, POSITION_SEND_INTERVAL_MS)

  function disconnect() {
    desired = false
    generation++
    clearTimeout(authRetry)
    clearWorld()
    void client.deactivate()
  }

  report('connecting')
  client.activate()
  return {
    disconnect,
    reconnect() {
      if (stopped) return
      desired = true
      client.activate()
    },
    destroy() {
      clearInterval(timer)
      disconnect()
    },
    getWorld: () => world,
    setPosition(x, y, facing, moving) {
      if (world.self) latest = { x: Math.round(x), y: Math.round(y), dir: TO_DIR[facing], moving }
    },
    async sendChat(draft) {
      if (!world.self || !client.connected) return 'disconnected'
      const content = readChatText({ text: draft })
      if (content === null) return 'invalid'
      try {
        client.publish({ destination: DESTINATION.sendChat, body: JSON.stringify({ content }) })
        return 'published'
      } catch {
        return client.connected ? 'unconfirmed' : 'disconnected'
      }
    },
  }
}
