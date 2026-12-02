import { useEffect, useRef, useState } from 'react'
import { ChatPanel } from './chat/ChatPanel'
import { createMetaverseGame } from './metaverse/createMetaverseGame'
import { createMultiplayer, type ChatEntry, type ConnectionInfo, type Multiplayer } from './metaverse/createMultiplayer'
import type { Position } from './metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const CHAT_ENTRY_LIMIT = 100
const SHOW_COORDINATES = new URLSearchParams(window.location.search).get('coords') === '1'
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

  function focusGame() {
    gameHost.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let disposed = false
    // StrictMode 중복 초기화 방지
    const frame = requestAnimationFrame(() => {
      multiplayer.current = createMultiplayer(SERVER_URL, setConnection, (entry) => {
        setChat((current) => [...current.slice(1 - CHAT_ENTRY_LIMIT), entry])
        if (entry.kind === 'message') game.current?.showChatBubble(entry)
      })
      game.current = createMetaverseGame(host, (nextPosition) => {
        if (SHOW_COORDINATES && !disposed) setPosition(nextPosition)
      }, multiplayer.current)
      game.current.setChatFocused(chatFocused.current)
    })

    // 페이지 이탈 시 연결 종료 및 뒤로가기 캐시 복원
    const disconnect = () => multiplayer.current?.disconnect()
    const reconnect = (event: PageTransitionEvent) => {
      if (event.persisted) multiplayer.current?.reconnect()
    }
    window.addEventListener('pagehide', disconnect)
    window.addEventListener('pageshow', reconnect)

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      window.removeEventListener('pagehide', disconnect)
      window.removeEventListener('pageshow', reconnect)
      multiplayer.current?.destroy()
      game.current?.destroy()
      multiplayer.current = null
      game.current = null
    }
  }, [])

  return (
    <main className="metaverse">
      <div
        className="plaza-game"
        ref={gameHost}
        tabIndex={0}
        aria-label="공용 광장 게임. 방향키 또는 WASD로 이동, Enter로 채팅."
        onPointerDown={focusGame}
      />
      <header className="plaza-info">
        <h1>공용 광장</h1>
        <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
        {SHOW_COORDINATES && position && <p>좌표 X {position.x}, Y {position.y}</p>}
      </header>
      <ChatPanel
        connected={connection.status === 'connected'}
        entries={chat}
        onSend={(draft) => multiplayer.current?.sendChat(draft) ?? Promise.resolve('disconnected')}
        onReturnToGame={focusGame}
        onFocusChange={(focused) => {
          chatFocused.current = focused
          game.current?.setChatFocused(focused)
        }}
      />
    </main>
  )
}

export default App
