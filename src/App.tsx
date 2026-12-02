import { useEffect, useRef, useState } from 'react'
import { createMetaverseGame } from './metaverse/createMetaverseGame'
import { createMultiplayer, type ConnectionInfo } from './metaverse/createMultiplayer'
import type { Position } from './metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const STATUS_LABEL = {
  connecting: '연결 중',
  connected: '연결됨',
  disconnected: '연결 끊김',
}

function App() {
  const gameHost = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let game: ReturnType<typeof createMetaverseGame> | undefined
    let multiplayer: ReturnType<typeof createMultiplayer> | undefined
    let disposed = false
    // StrictMode cleans up the first effect before this frame runs.
    const frame = requestAnimationFrame(() => {
      multiplayer = createMultiplayer(SERVER_URL, setConnection)
      game = createMetaverseGame(host, (nextPosition) => {
        if (!disposed) setPosition(nextPosition)
      }, multiplayer)
    })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      multiplayer?.destroy()
      game?.destroy(true)
    }
  }, [])

  return (
    <main>
      <h1>메타버스 PoC</h1>
      <p>방향키 또는 WASD로 이동</p>
      <p>{position ? `좌표 X ${position.x}, Y ${position.y}` : '공간을 불러오는 중…'}</p>
      <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
      <div ref={gameHost} />
    </main>
  )
}

export default App
