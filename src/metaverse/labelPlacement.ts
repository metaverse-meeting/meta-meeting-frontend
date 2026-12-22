import type { Rect } from './plazaMap.ts'

type Bounds = Pick<Rect, 'width' | 'height'>
const GAP = 3
const ROWS = [0, 1, -1, 2, -2, 3, -3]

// 닉네임과 포털 라벨을 가리지 않는 근처 위치 선택
export function placeLabel(preferred: Rect, bounds: Bounds, occupied: readonly Rect[], direction: 1 | -1): Rect {
  const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max))
  const within = (x: number, y: number) => ({
    ...preferred,
    x: clamp(x, bounds.width - preferred.width),
    y: clamp(y, bounds.height - preferred.height),
  })
  const available = (label: Rect) => occupied.every((item) =>
    label.x + label.width + GAP <= item.x || item.x + item.width + GAP <= label.x ||
    label.y + label.height + GAP <= item.y || item.y + item.height + GAP <= label.y,
  )
  for (const row of ROWS) {
    const candidate = within(preferred.x, preferred.y + direction * row * (preferred.height + GAP))
    if (available(candidate)) return candidate
  }
  for (const side of [-1, 1]) {
    const candidate = within(preferred.x + side * (preferred.width + GAP), preferred.y)
    if (available(candidate)) return candidate
  }
  return within(preferred.x, preferred.y)
}
