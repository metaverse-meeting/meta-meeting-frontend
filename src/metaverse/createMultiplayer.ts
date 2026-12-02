import { io, type Socket } from 'socket.io-client'
import {
  isPlayer, isPlayerId, isPosition, isSessionInit, POSITION_SEND_INTERVAL_MS,
  type ClientEvents, type Player, type Position, type ServerEvents,
} from './prototypeProtocol.ts'

const ACK_TIMEOUT_MS = 250

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'
export type ConnectionInfo = { status: ConnectionStatus; count: number }
export type World = { self: Player | null; peers: ReadonlyMap<string, Player> }

export function createMultiplayer(serverUrl: string, onConnection: (info: ConnectionInfo) => void) {
  const socket: Socket<ServerEvents, ClientEvents> = io(serverUrl, {
    autoConnect: false,
    closeOnBeforeunload: true,
    forceNew: true,
  })
  let world: World = { self: null, peers: new Map() }
  let latest: Position | undefined
  let acknowledged: Position | undefined
  let pending = false
  let lastSentAt = -Infinity

  function report(status: ConnectionStatus) {
    onConnection({ status, count: world.self ? world.peers.size + 1 : 0 })
  }

  function reset(status: ConnectionStatus) {
    world = { self: null, peers: new Map() }
    latest = acknowledged = undefined
    pending = false
    report(status)
  }

  socket.on('session:init', (session) => {
    if (!isSessionInit(session) || session.self.id !== socket.id) return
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
    world = { ...world, peers: new Map(world.peers).set(player.id, player) }
    report('connected')
  })

  socket.on('player:moved', (position) => {
    if (!isPlayerId(position) || !isPosition(position)) return
    const player = world.peers.get(position.id)
    if (!player) return
    world = { ...world, peers: new Map(world.peers).set(player.id, {
      ...player, x: position.x, y: position.y,
    }) }
  })

  socket.on('player:leave', (player) => {
    if (!isPlayerId(player) || !world.peers.has(player.id)) return
    const peers = new Map(world.peers)
    peers.delete(player.id)
    world = { ...world, peers }
    report('connected')
  })

  socket.on('disconnect', () => reset('disconnected'))
  socket.on('connect_error', () => reset('disconnected'))
  socket.io.on('reconnect_attempt', () => report('connecting'))

  const timer = setInterval(() => {
    const { self } = world
    const position = latest
    if (!self || !socket.connected || !position || pending) return
    if (acknowledged?.x === position.x && acknowledged.y === position.y) return
    const now = performance.now()
    if (now - lastSentAt < POSITION_SEND_INTERVAL_MS - 1) return

    // Keep only the newest sample and retry it if the transport drops it.
    pending = true
    lastSentAt = now
    socket.volatile.timeout(ACK_TIMEOUT_MS).emit('player:move', position, (error, accepted) => {
      if (world.self !== self) return
      pending = false
      if (!error && accepted === true) acknowledged = position
    })
  }, POSITION_SEND_INTERVAL_MS)

  report('connecting')
  socket.connect()

  return {
    getWorld: () => world,
    setPosition(x: number, y: number) {
      if (world.self && (latest?.x !== x || latest.y !== y)) latest = { x, y }
    },
    destroy() {
      clearInterval(timer)
      socket.io.off('reconnect_attempt')
      socket.removeAllListeners()
      socket.disconnect()
      world = { self: null, peers: new Map() }
    },
  }
}

export type Multiplayer = ReturnType<typeof createMultiplayer>
