import { canStand, type Position } from './plazaMap.ts'

export type { Position } from './plazaMap.ts'
export const POSITION_SEND_INTERVAL_MS = 67
export const SERVER_MOVE_INTERVAL_MS = 50
export const CHAT_MAX_LENGTH = 300
export const CHAT_SEND_INTERVAL_MS = 750

export type Facing = 'up' | 'down' | 'left' | 'right'
export type PlayerPose = Position & { facing: Facing }
export type Player = PlayerPose & { id: string; nickname: string; color: string; moving?: boolean }
export type PlayerMoved = PlayerPose & { id: string }
export type SessionInit = { self: Player; players: Player[] }
export type ChatMessage = {
  id: string
  senderId: string
  nickname: string
  text: string
}
export type ChatResult = 'sent' | 'published' | 'invalid' | 'rate-limited' | 'disconnected' | 'unconfirmed'

export interface ServerEvents {
  'session:init': (session: SessionInit) => void
  'player:join': (player: Player) => void
  'player:moved': (player: PlayerMoved) => void
  'player:leave': (player: { id: string }) => void
  'chat:message': (message: ChatMessage) => void
}

export interface ClientEvents {
  'player:move': (pose: PlayerPose, acknowledge: (accepted: boolean) => void) => void
  'chat:send': (
    message: { text: string },
    acknowledge: (result: Exclude<ChatResult, 'unconfirmed' | 'published'>) => void,
  ) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

// 채팅 본문 정규화 및 검증
export function readChatText(value: unknown): string | null {
  if (!isRecord(value) || typeof value.text !== 'string') return null
  const text = value.text.trim()
  return text.length > 0 && text.length <= CHAT_MAX_LENGTH ? text : null
}

export function isChatMessage(value: unknown): value is ChatMessage {
  return isRecord(value) && typeof value.text === 'string' && readChatText(value) === value.text &&
    typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.senderId === 'string' && value.senderId.length > 0 &&
    typeof value.nickname === 'string' && value.nickname.length > 0
}

export function isPlayerId(value: unknown): value is { id: string } {
  return isRecord(value) && typeof value.id === 'string' && value.id.length > 0
}

export function isPosition(value: unknown): value is Position {
  return isRecord(value) &&
    typeof value.x === 'number' && typeof value.y === 'number' && canStand(value.x, value.y)
}

export function isPlayerPose(value: unknown): value is PlayerPose {
  if (!isRecord(value)) return false
  const { facing } = value
  return (facing === 'up' || facing === 'down' || facing === 'left' || facing === 'right') && isPosition(value)
}

export function isPlayer(value: unknown): value is Player {
  return isRecord(value) &&
    typeof value.nickname === 'string' && value.nickname.length > 0 &&
    typeof value.color === 'string' && /^#[\da-f]{6}$/i.test(value.color) &&
    isPlayerPose(value) && isPlayerId(value)
}

export function isSessionInit(value: unknown): value is SessionInit {
  return isRecord(value) && isPlayer(value.self) &&
    Array.isArray(value.players) && value.players.every(isPlayer)
}
