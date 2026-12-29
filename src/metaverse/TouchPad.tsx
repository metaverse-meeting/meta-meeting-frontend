import type { Facing } from './prototypeProtocol'

const DIRECTIONS = [
  ['up', '위로 이동', '↑'],
  ['left', '왼쪽으로 이동', '←'],
  ['down', '아래로 이동', '↓'],
  ['right', '오른쪽으로 이동', '→'],
] as const

// 포인터 기반 터치 이동 입력
export function TouchPad({ onDirection }: { onDirection: (pointer: number, direction?: Facing) => void }) {
  return (
    <div className="touch-pad" role="group" aria-label="터치 이동">
      {DIRECTIONS.map(([direction, label, symbol]) => (
        <button key={direction} type="button" data-direction={direction} aria-label={label} tabIndex={-1}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            event.preventDefault()
            event.currentTarget.setPointerCapture(event.pointerId)
            onDirection(event.pointerId, direction)
          }}
          onPointerUp={(event) => onDirection(event.pointerId)}
          onPointerCancel={(event) => onDirection(event.pointerId)}
          onLostPointerCapture={(event) => onDirection(event.pointerId)}
        >{symbol}</button>
      ))}
    </div>
  )
}
