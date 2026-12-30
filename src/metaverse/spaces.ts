import {
  COURTYARD, LEGACY_PLAZA_GEOMETRY, LEGACY_PLAZA_SPAWN, PLAZA_GEOMETRY, START_POSITIONS, WALKWAYS,
  type MapGeometry, type Position, type Rect,
} from './plazaMap.ts'

import { CAMPUSES } from './roundPlaza.ts'

export type SpaceKey = 'plaza' | (typeof CAMPUSES)[number]['key']
type Target = Position & { id: string; name: string; range: number; color: string }
export type Interaction = Target & (
  { kind: 'portal'; destination: SpaceKey } |
  { kind: 'sign'; description: string } |
  { kind: 'group' }
)
export type Space = MapGeometry & {
  name: string
  spawn: Position
  walkways: readonly Rect[]
  courtyard: Rect
  interactions: readonly Interaction[]
}

const courtyard = { x: 252, y: 208, width: 456, height: 246 }
const campus: Omit<Space, 'name'> = {
  width: 960,
  height: 640,
  spawn: { x: 480, y: 490 },
  courtyard,
  walkways: [courtyard, { x: 452, y: 142, width: 56, height: 440 }],
  obstacles: [
    { kind: 'house', x: 406, y: 40, width: 148, height: 103, color: '#708aa4' },
    { kind: 'bench', x: 284, y: 350, width: 43, height: 15 },
    { kind: 'bench', x: 632, y: 350, width: 43, height: 15 },
    ...[[175, 173], [752, 173], [145, 478], [784, 478]].map(([x, y]) =>
      ({ kind: 'tree' as const, x, y, width: 26, height: 24 })),
  ],
  interactions: [
    { kind: 'portal', id: 'plaza', name: '공동 광장', destination: 'plaza', x: 480, y: 555, range: 42, color: '#72b9ac' },
    { kind: 'sign', id: 'guide', name: '공간 안내', x: 353, y: 434, range: 40, color: '#e4ccb0',
      description: '아래쪽 포털로 공동 광장에 돌아갈 수 있습니다.' },
  ],
}

export const CAMPUSES_BY_KEY = Object.fromEntries(CAMPUSES.map((entry) => [entry.key, entry])) as
  Record<Exclude<SpaceKey, 'plaza'>, (typeof CAMPUSES)[number]>

export const SPACES: Record<SpaceKey, Space> = {
  ...Object.fromEntries(CAMPUSES.map(({ key, name, color, place }): [SpaceKey, Space] => [key, {
    ...campus, name,
    interactions: [...campus.interactions, { kind: 'group', id: 'place', name: place, x: 480, y: 254, range: 42, color: '#daa65c' }],
    obstacles: campus.obstacles.map((item) => item.kind === 'house' ? { ...item, color } : item),
  }])) as Record<Exclude<SpaceKey, 'plaza'>, Space>,
  plaza: {
    name: '공동 광장', ...PLAZA_GEOMETRY, spawn: START_POSITIONS[0],
    walkways: [], courtyard: COURTYARD,
    interactions: CAMPUSES.map(({ key, name, color, portal }) => ({
      kind: 'portal', id: key, destination: key, name, color, ...portal, range: 70,
    })),
  },
}

// Figma 캠퍼스 프레임 기준 이동 영역과 상호작용 좌표
export function getDesignCampus(key: Exclude<SpaceKey, 'plaza'>): Space {
  const fallback = SPACES[key]
  return {
    ...fallback,
    width: 1440,
    height: 810,
    spawn: { x: 720, y: 665 },
    obstacles: [
      { kind: 'house', x: 0, y: 0, width: 1440, height: 546 },
      { kind: 'tree', x: 0, y: 594, width: 181, height: 216 },
      { kind: 'tree', x: 0, y: 634, width: 216, height: 176 },
      { kind: 'tree', x: 1259, y: 594, width: 181, height: 216 },
      { kind: 'tree', x: 1224, y: 634, width: 216, height: 176 },
    ],
    interactions: fallback.interactions.map((target) => ({
      ...target,
      ...(target.kind === 'group' ? { x: 920, y: 625 } :
        target.kind === 'portal' ? { x: 720, y: 752 } : { x: 390, y: 625 }),
      range: 62,
    })),
  }
}

export const LEGACY_PLAZA: Space = { ...SPACES.plaza, ...LEGACY_PLAZA_GEOMETRY, spawn: LEGACY_PLAZA_SPAWN, walkways: WALKWAYS, interactions: [] }

// 범위 안에서 가장 가까운 상호작용 대상
export function findInteraction(targets: readonly Interaction[], position: Position) {
  let nearest: Interaction | undefined
  let min = Infinity
  for (const target of targets) {
    const distance = Math.hypot(target.x - position.x, target.y - position.y)
    if (distance <= target.range && distance < min) {
      nearest = target
      min = distance
    }
  }
  return nearest
}
