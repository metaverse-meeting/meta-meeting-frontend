import {
  COURTYARD, OBSTACLES, START_POSITIONS, WALKWAYS, WORLD_HEIGHT, WORLD_WIDTH,
  type MapGeometry, type Position, type Rect,
} from './plazaMap.ts'

const UNIVERSITIES = [
  ['erica', '한양대학교 ERICA', '#cf655e'],
  ['inu', '인천대학교', '#609ed6'],
  ['khu', '경희대학교', '#ad6689'],
  ['dongduk', '동덕여자대학교', '#bc79bf'],
  ['smu', '상명대학교', '#659e80'],
  ['hufs', '한국외국어대학교 글로벌캠퍼스', '#677dba'],
  ['kangnam', '강남대학교', '#c68b42'],
] as const

export type SpaceKey = 'plaza' | (typeof UNIVERSITIES)[number][0]
type Target = Position & { id: string; name: string; range: number; color: string }
export type Interaction = Target & (
  { kind: 'portal'; destination: SpaceKey } |
  { kind: 'gameBooth' | 'sign'; description: string }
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
    { kind: 'gameBooth', id: 'booth', name: '게임 부스', x: 480, y: 254, range: 42, color: '#daa65c',
      description: '대학 공간에서 함께 즐길 게임 부스입니다. 게임 참여는 후속 단계에서 지원합니다.' },
    { kind: 'sign', id: 'guide', name: '공간 안내', x: 353, y: 434, range: 40, color: '#e4ccb0',
      description: '중앙에는 게임 부스가 있습니다. 아래쪽 포털로 공동 광장에 돌아갈 수 있습니다.' },
  ],
}

const portalPositions = [[124, 285], [254, 285], [400, 246], [576, 246], [752, 246], [897, 285], [1028, 285]]

export const SPACES: Record<SpaceKey, Space> = {
  ...Object.fromEntries(UNIVERSITIES.map(([key, name, color]): [SpaceKey, Space] => [key, {
    ...campus, name,
    obstacles: campus.obstacles.map((item) => item.kind === 'house' ? { ...item, color } : item),
  }])) as Record<Exclude<SpaceKey, 'plaza'>, Space>,
  plaza: {
    name: '공동 광장', width: WORLD_WIDTH, height: WORLD_HEIGHT, spawn: START_POSITIONS[0],
    obstacles: OBSTACLES, walkways: WALKWAYS, courtyard: COURTYARD,
    interactions: UNIVERSITIES.map(([destination, name, color], index) => ({
      kind: 'portal', id: destination, destination, name, color,
      x: portalPositions[index][0], y: portalPositions[index][1], range: 42,
    })),
  },
}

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
