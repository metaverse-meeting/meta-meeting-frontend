export type Position = { x: number; y: number }
export type Rect = Position & { width: number; height: number }
export type Obstacle = Rect & { kind: 'house' | 'tree' | 'fountain' | 'bench'; color?: string }

export type MapGeometry = { width: number; height: number; obstacles: readonly Obstacle[]; sceneryHeight?: number }

export const WORLD_WIDTH = 1152
export const WORLD_HEIGHT = 768
export const FOOT_RADIUS = 9
export const MIN_X = FOOT_RADIUS
export const MIN_Y = FOOT_RADIUS
export const MAX_X = WORLD_WIDTH - FOOT_RADIUS
export const MAX_Y = WORLD_HEIGHT - FOOT_RADIUS
export const COURTYARD = { x: 388, y: 264, width: 376, height: 248 }

export const WALKWAYS: readonly Rect[] = [
  { x: 0, y: 288, width: WORLD_WIDTH, height: 32 },
  { x: 0, y: 464, width: WORLD_WIDTH, height: 32 },
  { x: 552, y: 0, width: 48, height: WORLD_HEIGHT },
  COURTYARD,
  { x: 286, y: 256, width: 30, height: 56 },
  { x: 830, y: 256, width: 30, height: 56 },
  { x: 286, y: 480, width: 30, height: 58 },
  { x: 830, y: 480, width: 30, height: 58 },
  { x: 286, y: 596, width: 30, height: 64 },
  { x: 830, y: 596, width: 30, height: 64 },
]

const BUILDINGS: readonly Obstacle[] = [
  { kind: 'house', x: 226, y: 172, width: 148, height: 103, color: '#d87863' },
  { kind: 'house', x: 770, y: 172, width: 148, height: 103, color: '#669dc5' },
  { kind: 'house', x: 226, y: 510, width: 148, height: 103, color: '#aa88cb' },
  { kind: 'house', x: 770, y: 510, width: 148, height: 103, color: '#d6a24e' },
]

const LEGACY_OBSTACLES: readonly Obstacle[] = [
  ...BUILDINGS,
  { kind: 'fountain', x: 530, y: 328, width: 92, height: 78 },
  { kind: 'bench', x: 438, y: 350, width: 43, height: 15 },
  { kind: 'bench', x: 671, y: 350, width: 43, height: 15 },
  { kind: 'bench', x: 438, y: 427, width: 43, height: 15 },
  { kind: 'bench', x: 671, y: 427, width: 43, height: 15 },
  ...[
    [154, 226], [986, 226], [154, 544], [986, 544],
    [265, 378], [888, 382], [399, 192], [720, 188],
    [402, 588], [719, 591], [85, 345], [1049, 391],
    [75, 96], [166, 132], [328, 76], [449, 110], [666, 100], [824, 72], [968, 124], [1060, 88],
    [78, 692], [191, 660], [321, 680], [459, 655], [676, 669], [831, 663], [970, 679], [1050, 614],
  ].map(([x, y]): Obstacle => ({ kind: 'tree', x, y, width: 26, height: 24 })),
]

export const OBSTACLES: readonly Obstacle[] = [
  { kind: 'house', x: 42, y: 100, width: 148, height: 103, color: '#d87863' },
  { kind: 'house', x: 962, y: 100, width: 148, height: 103, color: '#669dc5' },
  { kind: 'fountain', x: 530, y: 328, width: 92, height: 78 },
  { kind: 'bench', x: 390, y: 426, width: 43, height: 15 },
  { kind: 'bench', x: 719, y: 426, width: 43, height: 15 },
  ...[[85, 252], [1040, 252], [188, 490], [940, 490], [84, 634], [1050, 625],
    [410, 92], [714, 92], [520, 672], [605, 672]].map(([x, y]): Obstacle =>
    ({ kind: 'tree', x, y, width: 26, height: 24 })),
]

export const START_POSITIONS: readonly Position[] = [
  ...[550, 584, 516, 618, 482, 652, 448, 686].map((x) => ({ x, y: 466 })),
  ...[452, 488, 524, 560, 596, 632, 668, 704].map((x) => ({ x, y: 303 })),
]

export const LEGACY_PLAZA_GEOMETRY = { width: WORLD_WIDTH, height: WORLD_HEIGHT, obstacles: LEGACY_OBSTACLES }

export const PLAZA_GEOMETRY = { width: WORLD_WIDTH, height: WORLD_HEIGHT, obstacles: OBSTACLES }

// 공유 발밑 충돌 판정
export function canStand(x: number, y: number, map: MapGeometry = PLAZA_GEOMETRY): boolean {
  return x >= MIN_X && x <= map.width - FOOT_RADIUS && y >= (map.sceneryHeight ?? 0) + MIN_Y && y <= map.height - FOOT_RADIUS &&
    !map.obstacles.some((rect) =>
      x + FOOT_RADIUS > rect.x && x - FOOT_RADIUS < rect.x + rect.width &&
      y + FOOT_RADIUS > rect.y && y - FOOT_RADIUS < rect.y + rect.height,
    )
}

// 장애물 모서리를 따라 미끄러지는 축별 이동
export function moveOnPlaza(position: Position, dx: number, dy: number, map: MapGeometry = PLAZA_GEOMETRY): Position {
  let { x, y } = position
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 4))
  for (let step = 0; step < steps; step++) {
    const nextX = Math.max(MIN_X, Math.min(map.width - FOOT_RADIUS, x + dx / steps))
    if (canStand(nextX, y, map)) x = nextX
    const nextY = Math.max((map.sceneryHeight ?? 0) + MIN_Y, Math.min(map.height - FOOT_RADIUS, y + dy / steps))
    if (canStand(x, nextY, map)) y = nextY
  }
  return { x, y }
}
