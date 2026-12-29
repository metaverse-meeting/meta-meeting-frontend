import { io, type Socket } from 'socket.io-client'
import {
  isChatMessage, isPlayer, isPlayerId, isPlayerPose, isSessionInit, POSITION_SEND_INTERVAL_MS, readChatText,
  type ChatMessage, type ChatResult, type ClientEvents, type Facing, type Player, type PlayerPose, type ServerEvents,
} from './prototypeProtocol.ts'

const ACK_TIMEOUT_MS = 250
const CHAT_ACK_TIMEOUT_MS = 2000
const SNAPSHOT_TIMEOUT_MS = 8000

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'
export type ConnectionInfo = { status: ConnectionStatus; count: number; message?: string; action?: 'retry' | 'check-token' | 'session-replaced' }
export type World = { self: Player | null; peers: ReadonlyMap<string, Player> }
export type ChatEntry =
  | (ChatMessage & { kind: 'message'; own: boolean })
  | { kind: 'join' | 'leave'; id: string; nickname: string }

export type Multiplayer = {
  sendChat(draft: string): Promise<ChatResult>
  disconnect(): void
  reconnect(): void
  getWorld(): World
  setPosition(x: number, y: number, facing: Facing, moving: boolean): void
  destroy(): void
}

// Socket.IO 광장 접속과 스냅샷 동기화
export function createMultiplayer(
  serverUrl: string,
  onConnection: (info: ConnectionInfo) => void,
  onChatEntry?: (entry: ChatEntry) => void,
) {
  const socket: Socket<ServerEvents, ClientEvents> = io(serverUrl, {
    autoConnect: false,
    forceNew: true,
  })
  let world: World = { self: null, peers: new Map() }
  let latest: PlayerPose | undefined
  let acknowledged: PlayerPose | undefined
  let pending = false
  let lastSentAt = -Infinity
  let snapshotTimeout: ReturnType<typeof setTimeout> | undefined

  function report(status: ConnectionStatus, message?: string, action?: ConnectionInfo['action']) {
    onConnection({ status, count: world.self ? world.peers.size + 1 : 0, message, action })
  }

  function reset(message: string) {
    clearTimeout(snapshotTimeout)
    world = { self: null, peers: new Map() }
    latest = acknowledged = undefined
    pending = false
    report('disconnected', message, 'retry')
  }

  socket.on('connect', () => {
    clearTimeout(snapshotTimeout)
    snapshotTimeout = setTimeout(() => {
      socket.disconnect()
      reset('광장 사용자 목록을 받지 못했습니다. 연결을 다시 시도해 주세요.')
    }, SNAPSHOT_TIMEOUT_MS)
  })

  socket.on('session:init', (session) => {
    if (!isSessionInit(session) || session.self.id !== socket.id) return
    clearTimeout(snapshotTimeout)
    const peers = new Map<string, Player>()
    for (const player of session.players) {
      if (player.id !== session.self.id) peers.set(player.id, player)
    }
    latest = undefined
    acknowledged = session.self
    pending = false
    world = { self: session.self, peers }
    report('connected')
  })

  socket.on('player:join', (player) => {
    if (!world.self || !isPlayer(player) || player.id === world.self.id) return
    const alreadyPresent = world.peers.has(player.id)
    world = { ...world, peers: new Map(world.peers).set(player.id, player) }
    report('connected')
    if (!alreadyPresent) onChatEntry?.({ kind: 'join', id: `join:${player.id}`, nickname: player.nickname })
  })

  socket.on('player:moved', (position) => {
    if (!isPlayerId(position) || !isPlayerPose(position)) return
    const player = world.peers.get(position.id)
    if (!player) return
    world = { ...world, peers: new Map(world.peers).set(player.id, {
      ...player, x: position.x, y: position.y, facing: position.facing,
    }) }
  })

  socket.on('player:leave', (player) => {
    if (!isPlayerId(player)) return
    const departing = world.peers.get(player.id)
    if (!departing) return
    const peers = new Map(world.peers)
    peers.delete(player.id)
    world = { ...world, peers }
    report('connected')
    onChatEntry?.({ kind: 'leave', id: `leave:${player.id}`, nickname: departing.nickname })
  })

  socket.on('chat:message', (message) => {
    if (!world.self || !isChatMessage(message)) return
    onChatEntry?.({ ...message, kind: 'message', own: message.senderId === world.self.id })
  })

  socket.on('disconnect', () => reset('광장 연결이 끊겼습니다.'))
  socket.on('connect_error', () => reset('광장 서버에 연결할 수 없습니다.'))
  socket.io.on('reconnect_attempt', () => report('connecting'))

  const timer = setInterval(() => {
    const { self } = world
    const position = latest
    if (!self || !socket.connected || !position || pending) return
    if (acknowledged?.x === position.x && acknowledged.y === position.y && acknowledged.facing === position.facing) return
    const now = performance.now()
    if (now - lastSentAt < POSITION_SEND_INTERVAL_MS - 1) return

    pending = true
    lastSentAt = now
    socket.volatile.timeout(ACK_TIMEOUT_MS).emit('player:move', position, (error, accepted) => {
      if (world.self !== self) return
      pending = false
      if (!error && accepted === true) acknowledged = position
    })
  }, POSITION_SEND_INTERVAL_MS)

  // 채팅 전송 및 확인 응답 처리
  async function sendChat(draft: string): Promise<ChatResult> {
    if (!world.self || !socket.connected) return 'disconnected'
    const text = readChatText({ text: draft })
    if (text === null) return 'invalid'
    try {
      const result = await socket.timeout(CHAT_ACK_TIMEOUT_MS).emitWithAck('chat:send', { text })
      switch (result) {
        case 'sent':
        case 'invalid':
        case 'rate-limited':
        case 'disconnected':
          return result
        default:
          return 'unconfirmed'
      }
    } catch {
      return socket.connected ? 'unconfirmed' : 'disconnected'
    }
  }

  report('connecting')
  socket.connect()

  return {
    sendChat,
    disconnect() {
      socket.disconnect()
    },
    reconnect() {
      if (socket.connected) return
      report('connecting')
      socket.connect()
    },
    getWorld: () => world,
    setPosition(x: number, y: number, facing: Facing = 'down') {
      if (world.self && (latest?.x !== x || latest.y !== y || latest.facing !== facing)) latest = { x, y, facing }
    },
    destroy() {
      clearInterval(timer)
      clearTimeout(snapshotTimeout)
      socket.io.off('reconnect_attempt')
      socket.removeAllListeners()
      socket.disconnect()
      world = { self: null, peers: new Map() }
    },
  }
}
