import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { Server } from 'socket.io'
import { START_POSITIONS } from '../src/metaverse/plazaMap.ts'
import {
  CHAT_SEND_INTERVAL_MS, SERVER_MOVE_INTERVAL_MS, isPlayerPose, readChatText,
  type ClientEvents, type Player, type ServerEvents,
} from '../src/metaverse/prototypeProtocol.ts'

const DEFAULT_PORT = 3001
const DEFAULT_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'
const COLORS = ['#2563eb', '#b91c1c', '#047857', '#7e22ce', '#a16207', '#0e7490']

const port = Number(process.env.PROTOTYPE_PORT ?? DEFAULT_PORT)
const origins = (process.env.PROTOTYPE_CLIENT_ORIGINS ?? DEFAULT_ORIGINS)
  .split(',').map((origin) => origin.trim()).filter(Boolean)
const httpServer = createServer()
const io = new Server<ClientEvents, ServerEvents>(httpServer, {
  cors: { origin: origins },
  allowRequest: (request, done) => {
    const { origin } = request.headers
    done(null, origin === undefined || origins.includes(origin))
  },
  maxHttpBufferSize: 4096,
})

const players = new Map<string, Player>()
let nextPlayerNumber = 1

io.on('connection', (socket) => {
  const number = nextPlayerNumber++
  const preferred = START_POSITIONS[(number - 1) % START_POSITIONS.length]
  const occupied = [...players.values()]
  const spawn = [preferred, ...START_POSITIONS].find((point) =>
    occupied.every(({ x, y }) => Math.hypot(point.x - x, point.y - y) >= 26),
  ) ?? preferred
  const player: Player = {
    id: socket.id,
    nickname: `참가자 ${number}`,
    color: COLORS[(number - 1) % COLORS.length],
    ...spawn,
    facing: 'down',
  }
  players.set(socket.id, player)
  socket.emit('session:init', { self: player, players: [...players.values()] })
  socket.broadcast.emit('player:join', player)

  let lastMoveAt = -Infinity
  socket.on('player:move', (position, acknowledge) => {
    const now = performance.now()
    if (players.get(socket.id) !== player || now - lastMoveAt < SERVER_MOVE_INTERVAL_MS) {
      if (typeof acknowledge === 'function') acknowledge(false)
      return
    }

    lastMoveAt = now
    const accepted = isPlayerPose(position)
    if (accepted && (player.x !== position.x || player.y !== position.y || player.facing !== position.facing)) {
      player.x = position.x
      player.y = position.y
      player.facing = position.facing
      socket.broadcast.emit('player:moved', { id: player.id, x: player.x, y: player.y, facing: player.facing })
    }
    if (typeof acknowledge === 'function') acknowledge(accepted)
  })

  let lastChatAt = -Infinity
  // 발신자 확인 및 채팅 브로드캐스트
  socket.on('chat:send', (payload, acknowledge) => {
    if (typeof acknowledge !== 'function') return
    if (players.get(socket.id) !== player) return acknowledge('disconnected')
    const now = performance.now()
    if (now - lastChatAt < CHAT_SEND_INTERVAL_MS) return acknowledge('rate-limited')
    lastChatAt = now
    const text = readChatText(payload)
    if (text === null) return acknowledge('invalid')

    io.emit('chat:message', {
      id: randomUUID(),
      senderId: player.id,
      nickname: player.nickname,
      text,
    })
    acknowledge('sent')
  })

  socket.on('disconnect', () => {
    players.delete(socket.id)
    socket.broadcast.emit('player:leave', { id: socket.id })
  })
})

httpServer.listen(port, '127.0.0.1', () => {
  const address = httpServer.address()
  if (address && typeof address === 'object') {
    console.log(`Prototype Socket.IO server listening on http://127.0.0.1:${address.port}`)
  }
})
