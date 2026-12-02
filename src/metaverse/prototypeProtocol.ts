export const WIDTH = 800
export const HEIGHT = 500
export const PLAYER_SIZE = 32
export const MIN_X = PLAYER_SIZE / 2
export const MAX_X = WIDTH - MIN_X
export const MIN_Y = PLAYER_SIZE / 2
export const MAX_Y = HEIGHT - MIN_Y
export const POSITION_SEND_INTERVAL_MS = 67
export const SERVER_MOVE_INTERVAL_MS = 50

export type Position = { x: number; y: number }
export type Player = Position & { id: string; nickname: string; color: string }
export type PlayerMoved = Position & { id: string }
export type SessionInit = { self: Player; players: Player[] }

export interface ServerEvents {
  'session:init': (session: SessionInit) => void
  'player:join': (player: Player) => void
  'player:moved': (player: PlayerMoved) => void
  'player:leave': (player: { id: string }) => void
}

export interface ClientEvents {
  'player:move': (position: Position, acknowledge: (accepted: boolean) => void) => void
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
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
