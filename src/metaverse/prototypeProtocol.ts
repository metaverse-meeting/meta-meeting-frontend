export const WIDTH = 800
export const HEIGHT = 500
export const PLAYER_SIZE = 32
export const MIN_X = PLAYER_SIZE / 2
export const MAX_X = WIDTH - MIN_X
export const MIN_Y = PLAYER_SIZE / 2
export const MAX_Y = HEIGHT - MIN_Y
export const POSITION_SEND_INTERVAL_MS = 67
export const SERVER_MOVE_INTERVAL_MS = 50
export const CHAT_MAX_LENGTH = 300
export const CHAT_SEND_INTERVAL_MS = 750

export type Position = { x: number; y: number }
export type Player = Position & { id: string; nickname: string; color: string }
export type PlayerMoved = Position & { id: string }
export type SessionInit = { self: Player; players: Player[] }
export type ChatMessage = {
  id: string
  senderId: string
  nickname: string
  text: string
}
export type ChatResult = 'sent' | 'invalid' | 'rate-limited' | 'disconnected' | 'unconfirmed'

export interface ServerEvents {
  'session:init': (session: SessionInit) => void
  'player:join': (player: Player) => void
  'player:moved': (player: PlayerMoved) => void
  'player:leave': (player: { id: string }) => void
  'chat:message': (message: ChatMessage) => void
}

export interface ClientEvents {
  'player:move': (position: Position, acknowledge: (accepted: boolean) => void) => void
  'chat:send': (
    message: { text: string },
    acknowledge: (result: Exclude<ChatResult, 'unconfirmed'>) => void,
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
    typeof value.x === 'number' && Number.isFinite(value.x) && value.x >= MIN_X && value.x <= MAX_X &&
    typeof value.y === 'number' && Number.isFinite(value.y) && value.y >= MIN_Y && value.y <= MAX_Y
}

export function isPlayer(value: unknown): value is Player {
  return isRecord(value) &&
    typeof value.nickname === 'string' && value.nickname.length > 0 &&
    typeof value.color === 'string' && /^#[\da-f]{6}$/i.test(value.color) &&
    isPosition(value) && isPlayerId(value)
}

export function isSessionInit(value: unknown): value is SessionInit {
  return isRecord(value) && isPlayer(value.self) &&
    Array.isArray(value.players) && value.players.every(isPlayer)
}
