import { useEffect, useRef, useState } from 'react'
import { createMetaverseGame, type Position } from './metaverse/createMetaverseGame'

function App() {
  const gameHost = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<Position | null>(null)

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let game: ReturnType<typeof createMetaverseGame> | undefined
    let disposed = false
    // StrictMode cleans up the first effect before this frame runs.
    const frame = requestAnimationFrame(() => {
      game = createMetaverseGame(host, (nextPosition) => {
        if (!disposed) setPosition(nextPosition)
      })
    })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      game?.destroy(true)
    }
  }, [])

  return (
    <main>
      <h1>메타버스 PoC</h1>
      <p>방향키 또는 WASD로 이동</p>
      <p>{position ? `좌표 X ${position.x}, Y ${position.y}` : '공간을 불러오는 중…'}</p>
      <div ref={gameHost} />
    </main>
  )
}

export default App
