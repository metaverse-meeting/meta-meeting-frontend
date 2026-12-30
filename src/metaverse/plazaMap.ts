export type Position = { x: number; y: number }
export type Rect = Position & { width: number; height: number }
export type Obstacle = Rect & { kind: 'house' | 'tree' | 'fountain' | 'bench' | 'garden' | 'lamp'; color?: string }

type Ellipse = Position & { radiusX: number; radiusY: number }
export type MapGeometry = { width: number; height: number; obstacles: readonly Obstacle[]; fountain?: Ellipse }

const LEGACY_WIDTH = 1152
const LEGACY_HEIGHT = 768
export const WORLD_WIDTH = 2816
export const WORLD_HEIGHT = 1872
export const FOOT_RADIUS = 9
export const MIN_X = FOOT_RADIUS
export const MIN_Y = FOOT_RADIUS
export const MAX_X = WORLD_WIDTH - FOOT_RADIUS
export const MAX_Y = WORLD_HEIGHT - FOOT_RADIUS
export const COURTYARD = { x: 388, y: 264, width: 376, height: 248 }

export const WALKWAYS: readonly Rect[] = [
  { x: 0, y: 288, width: LEGACY_WIDTH, height: 32 },
  { x: 0, y: 464, width: LEGACY_WIDTH, height: 32 },
  { x: 552, y: 0, width: 48, height: LEGACY_HEIGHT },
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

// 확장 광장 이미지의 정원 경계와 광장 비품 발밑 영역
const GARDENS: readonly Rect[] = [
  { x: 0, y: 0, width: 126, height: 390 },
  { x: 0, y: 514, width: 126, height: 325 },
  { x: 0, y: 1018, width: 126, height: 106 },
  { x: 0, y: 1232, width: 126, height: 640 },
  { x: 0, y: 0, width: 632, height: 39 },
  { x: 0, y: 1782, width: 618, height: 90 },
  { x: 246, y: 148, width: 574, height: 686 },
  { x: 246, y: 1234, width: 574, height: 366 },
  { x: 1028, y: 0, width: 282, height: 254 },
  { x: 1028, y: 1525, width: 314, height: 347 },
  { x: 246, y: 1034, width: 740, height: 90 },
  { x: 915, y: 1124, width: 140, height: 33 },
  { x: 950, y: 1157, width: 87, height: 36 },
  { x: 982, y: 1193, width: 36, height: 33 },
]

export const OBSTACLES: readonly Obstacle[] = [
  ...GARDENS.flatMap((rect): Obstacle[] => [
    { ...rect, kind: 'garden' },
    { ...rect, kind: 'garden', x: WORLD_WIDTH - rect.x - rect.width },
  ]),
  ...[
    [1106, 799], [1710, 799], [1106, 1069], [1710, 1069],
    [1322, 1188], [1495, 1188], [1122, 1470], [1238, 1470], [1578, 1470], [1694, 1470],
    [1122, 324], [1238, 324], [1578, 324], [1694, 324],
    [362, 88], [490, 88], [2326, 88], [2454, 88],
    [350, 1715], [470, 1715], [2346, 1715], [2466, 1715],
    [118, 442], [2698, 442], [118, 1172], [2698, 1172],
  ].map(([x, y]): Obstacle => ({ kind: 'bench', x: x - 32, y: y - 10, width: 64, height: 20 })),
  ...[
    [1318, 654], [1498, 654], [1042, 822], [1774, 822], [1042, 1094], [1774, 1094],
    [1178, 348], [1638, 348], [1178, 1498], [1638, 1498],
    [426, 108], [2390, 108], [410, 1742], [2406, 1742],
    [218, 848], [2598, 848], [218, 1050], [2598, 1050],
    [58, 490], [2758, 490], [58, 1230], [2758, 1230],
  ].map(([x, y]): Obstacle => ({ kind: 'lamp', x: x - 10, y: y - 10, width: 20, height: 20 })),
]

export const PLAZA_FOUNTAIN = { x: 1408, y: 936, radiusX: 236, radiusY: 161 }

export const START_POSITIONS: readonly Position[] = [
  ...[1408, 1452, 1364, 1496, 1320, 1540, 1276, 1584].map((x) => ({ x, y: 1136 })),
  ...[1374, 1442, 1306, 1510, 1238, 1578, 1170, 1646].map((x) => ({ x, y: 1244 })),
]

export const LEGACY_PLAZA_GEOMETRY = { width: LEGACY_WIDTH, height: LEGACY_HEIGHT, obstacles: LEGACY_OBSTACLES }
export const LEGACY_PLAZA_SPAWN = { x: 550, y: 466 }

export const PLAZA_GEOMETRY: MapGeometry = {
  width: WORLD_WIDTH, height: WORLD_HEIGHT, obstacles: OBSTACLES, fountain: PLAZA_FOUNTAIN,
}

// 공유 발밑 충돌 판정
export function canStand(x: number, y: number, map: MapGeometry = PLAZA_GEOMETRY): boolean {
  const fountain = map.fountain
  if (fountain && ((x - fountain.x) / (fountain.radiusX + FOOT_RADIUS)) ** 2 +
    ((y - fountain.y) / (fountain.radiusY + FOOT_RADIUS)) ** 2 < 1) return false
  return x >= MIN_X && x <= map.width - FOOT_RADIUS && y >= MIN_Y && y <= map.height - FOOT_RADIUS &&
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
    const nextY = Math.max(MIN_Y, Math.min(map.height - FOOT_RADIUS, y + dy / steps))
    if (canStand(x, nextY, map)) y = nextY
  }
  return { x, y }
}
