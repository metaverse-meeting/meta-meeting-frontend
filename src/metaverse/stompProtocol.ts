import type { Facing, Position } from './prototypeProtocol.ts'

export const PLAZA = 'plaza'
export const PLAZA_MAP = 'plaza_01'
const SPACE_APP = `/app/spaces/${PLAZA}`
const SPACE_TOPIC = `/topic/spaces/${PLAZA}`
export const DESTINATION = {
  enter: `${SPACE_APP}/enter`,
  move: `${SPACE_APP}/move`,
  sendChat: `${SPACE_APP}/chat`,
  space: '/user/queue/space',
  session: '/user/queue/session',
  errors: '/user/queue/errors',
  presence: `${SPACE_TOPIC}/presence`,
  positions: `${SPACE_TOPIC}/positions`,
  chat: `${SPACE_TOPIC}/chat`,
}

export const TO_DIR = { up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' } as const
const FACING = { UP: 'up', DOWN: 'down', LEFT: 'left', RIGHT: 'right' } as const
type Dir = (typeof TO_DIR)[Facing]
export type Identity = { userId: number; nickname: string; avatarCode: string }
type Presence = Identity & Position
type Pose = Position & { dir: Dir }
type Update = Pose & { userId: number; moving: boolean }

type EventData = {
  ENTERED: { spaceKey: string; mapCode: string; spawn: Position }
  SNAPSHOT: { players: (Presence & { dir: Dir })[] }
  JOINED: Presence
  LEFT: { userId: number }
  POSITIONS: { players: Update[] }
  SPACE_MESSAGE: { userId: number; nickname: string; content: string }
  SESSION_REPLACED: { reason: string }
  ERROR: { code: string; message: string }
}

type Envelope<T extends keyof EventData> = { type: T; data: EventData[T]; sentAt: string }

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function id(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function position(value: unknown): value is Position {
  return record(value) && Number.isFinite(value.x) && Number.isFinite(value.y)
}

function direction(value: unknown): value is Dir {
  return typeof value === 'string' && Object.hasOwn(FACING, value)
}

function presence(value: unknown): value is Presence {
  return record(value) && id(value.userId) && text(value.nickname) && text(value.avatarCode) && position(value)
}

const validate = {
  ENTERED: (value) => record(value) && text(value.spaceKey) && text(value.mapCode) && position(value.spawn),
  SNAPSHOT: (value) => record(value) && Array.isArray(value.players) &&
    value.players.every((player: unknown) => record(player) && direction(player.dir) && presence(player)),
  JOINED: presence,
  LEFT: (value) => record(value) && id(value.userId),
  POSITIONS: (value) => record(value) && Array.isArray(value.players) && value.players.every((player: unknown) =>
    record(player) && id(player.userId) && direction(player.dir) && typeof player.moving === 'boolean' && position(player)),
  SPACE_MESSAGE: (value) => record(value) && id(value.userId) && text(value.nickname) &&
    text(value.content) && value.content.length <= 300,
  SESSION_REPLACED: (value) => record(value) && text(value.reason),
  ERROR: (value) => record(value) && text(value.code) && text(value.message),
} satisfies Record<keyof EventData, (value: unknown) => boolean>

// 목적지별 STOMP 메시지 검증
export function parseEnvelope<T extends keyof EventData>(body: string, type: T): Envelope<T> | null {
  try {
    const value: unknown = JSON.parse(body)
    if (!record(value) || value.type !== type || typeof value.sentAt !== 'string' ||
      !Number.isFinite(Date.parse(value.sentAt)) || !validate[type](value.data)) return null
    return { type, data: value.data as EventData[T], sentAt: value.sentAt }
  } catch {
    return null
  }
}

export function readIdentity(value: unknown): Identity | null {
  if (!record(value) || value.success !== true || !record(value.data)) return null
  const { userId, onboardingCompleted, profile } = value.data
  if (onboardingCompleted !== true || !id(userId) || !record(profile) ||
    !text(profile.nickname) || !text(profile.avatarCode)) return null
  return { userId, nickname: profile.nickname, avatarCode: profile.avatarCode }
}

export function toFacing(dir: Dir): Facing {
  return FACING[dir]
}
