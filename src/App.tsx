import { useEffect, useRef, useState } from 'react'
import { ChatPanel } from './chat/ChatPanel'
import { createMetaverseGame } from './metaverse/createMetaverseGame'
import { createMultiplayer, type ChatEntry, type ConnectionInfo, type Multiplayer } from './metaverse/createMultiplayer'
import type { Position } from './metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const CHAT_ENTRY_LIMIT = 100
const STATUS_LABEL = {
  connecting: '연결 중',
  connected: '연결됨',
  disconnected: '연결 끊김',
}

function App() {
  const gameHost = useRef<HTMLDivElement>(null)
  const game = useRef<ReturnType<typeof createMetaverseGame>>(null)
  const multiplayer = useRef<Multiplayer>(null)
  const chatFocused = useRef(false)
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })
  const [chat, setChat] = useState<ChatEntry[]>([])

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let disposed = false
    // StrictMode 중복 초기화 방지
    const frame = requestAnimationFrame(() => {
      multiplayer.current = createMultiplayer(SERVER_URL, setConnection, (entry) => {
        setChat((current) => [...current.slice(1 - CHAT_ENTRY_LIMIT), entry])
      })
      game.current = createMetaverseGame(host, (nextPosition) => {
        if (!disposed) setPosition(nextPosition)
      }, multiplayer.current)
      game.current.setChatFocused(chatFocused.current)
    })

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      multiplayer.current?.destroy()
      game.current?.destroy()
      multiplayer.current = null
      game.current = null
    }
  }, [])

  return (
    <main>
      <h1>메타버스 PoC</h1>
      <p>방향키 또는 WASD로 이동</p>
      <p>{position ? `좌표 X ${position.x}, Y ${position.y}` : '공간을 불러오는 중…'}</p>
      <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
      <div className="metaverse-layout">
        <div ref={gameHost} />
        <ChatPanel
          connected={connection.status === 'connected'}
          entries={chat}
          onSend={(draft) => multiplayer.current?.sendChat(draft) ?? Promise.resolve('disconnected')}
          onFocusChange={(focused) => {
            chatFocused.current = focused
            game.current?.setChatFocused(focused)
          }}
        />
      </div>
    </main>
  )
}

export default App
