import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { MatchingDemo } from './matching/MatchingDemo'
import { EMPTY_MATCHING, updateDemoMatching } from './matching/demoMatching'
import { QuizDemo } from './game/QuizDemo'
import { ChatPanel } from './chat/ChatPanel'
import { createMetaverseGame } from './metaverse/createMetaverseGame'
import { createMultiplayer, type ChatEntry, type ConnectionInfo, type Multiplayer } from './metaverse/createMultiplayer'
import { createStompMultiplayer } from './metaverse/createStompMultiplayer'
import { SPACES, type SpaceKey, type Interaction } from './metaverse/spaces'
import type { Position } from './metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const USE_STOMP = import.meta.env.VITE_REALTIME_TRANSPORT === 'stomp'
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
  const activeSpace = useRef<SpaceKey>('plaza')
  const dialogOpen = useRef(false)
  const dialogElement = useRef<HTMLDialogElement>(null)
  const [space, setSpace] = useState<SpaceKey>('plaza')
  const [target, setTarget] = useState<Interaction>()
  const [dialog, setDialog] = useState<Exclude<Interaction, { kind: 'portal' }> | { kind: 'matching'; name: string }>()
  const [matching, dispatchMatching] = useReducer(updateDemoMatching, EMPTY_MATCHING)
  const awardDemoTickets = useCallback((count: number) => dispatchMatching({ type: 'award', count }), [])
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [credentials, setCredentials] = useState<{ token: string }>()

  const closeDialog = useCallback(() => dialogElement.current?.close(), [])

  function focusGame() {
    gameHost.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let disposed = false
    // StrictMode 중복 초기화 방지
    const frame = requestAnimationFrame(() => {
      const onChatEntry = (entry: ChatEntry) => {
        if (activeSpace.current !== 'plaza') return
        setChat((current) => [...current.slice(1 - CHAT_ENTRY_LIMIT), entry])
        if (entry.kind === 'message') game.current?.showChatBubble(entry)
      }
      multiplayer.current = USE_STOMP
        ? createStompMultiplayer({
          brokerURL: import.meta.env.VITE_STOMP_WS_URL || 'ws://localhost:8080/ws',
          apiURL: import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080/api/v1',
          getAccessToken: () => credentials?.token,
          onConnection: setConnection,
          onChatEntry,
        })
        : createMultiplayer(SERVER_URL, setConnection, onChatEntry)
      game.current = createMetaverseGame(host, (nextPosition) => {
        if (SHOW_COORDINATES && !disposed) setPosition(nextPosition)
      }, multiplayer.current, USE_STOMP ? undefined : {
        onTarget: setTarget,
        onInteract: (interaction) => {
          if (interaction.kind === 'portal') {
            activeSpace.current = interaction.destination
            if (interaction.destination === 'plaza') multiplayer.current?.reconnect()
            else multiplayer.current?.disconnect()
            game.current?.enterSpace(interaction.destination)
            chatFocused.current = false
            setSpace(interaction.destination)
            focusGame()
          } else {
            dialogOpen.current = true
            game.current?.setChatFocused(true)
            setDialog(interaction)
          }
        },
      })
      if (activeSpace.current !== 'plaza') {
        multiplayer.current.disconnect()
        game.current.enterSpace(activeSpace.current)
      }
      game.current.setChatFocused(chatFocused.current || dialogOpen.current)
    })

    // 페이지 이탈 시 연결 종료 및 뒤로가기 캐시 복원
    const disconnect = () => multiplayer.current?.disconnect()
    const reconnect = (event: PageTransitionEvent) => {
      if (event.persisted && activeSpace.current === 'plaza') multiplayer.current?.reconnect()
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
  }, [credentials])

  return (
    <main className="metaverse">
      <div
        className="plaza-game"
        ref={gameHost}
        tabIndex={0}
        aria-label={SPACES[space].name + ' 게임. 방향키 또는 WASD로 이동.'}
        onPointerDown={focusGame}
      />
      <div className="hud-top">
        <header className="plaza-info">
          <h1>{SPACES[space].name}</h1>
          {space === 'plaza' ? (
            <>
              <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
              {connection.message && <p role="alert">{connection.message}</p>}
            </>
          ) : <p role="status">로컬 시연 · 대학 공간</p>}
          {SHOW_COORDINATES && position && <p>좌표 X {position.x}, Y {position.y}</p>}
        </header>
        {!USE_STOMP && <button type="button" className="matching-menu" onClick={() => {
          if (dialogOpen.current) return
          dialogOpen.current = true
          game.current?.setChatFocused(true)
          setDialog({ kind: 'matching', name: '매칭 체험' })
        }}><strong>매칭</strong><span>시연용 {matching.tickets}장</span></button>}
        {USE_STOMP && (
          <form className="stomp-auth" onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const token = new FormData(form).get('accessToken')
            if (typeof token !== 'string' || !token.trim()) return
            setChat([])
            setCredentials({ token: token.trim() })
            form.reset()
            focusGame()
          }}>
            <label>테스트 Access Token <input name="accessToken" type="password" autoComplete="off" required /></label>
            <button type="submit">연결</button>
          </form>
        )}
      </div>
      <div className="hud-bottom">
        {target && !dialog && <p className="interaction-hint"><kbd>E</kbd><span>{target.name}</span></p>}
        {space === 'plaza' && <ChatPanel
          connected={connection.status === 'connected'}
          entries={chat}
          onSend={(draft) => multiplayer.current?.sendChat(draft) ?? Promise.resolve('disconnected')}
          onReturnToGame={focusGame}
          onFocusChange={(focused) => {
            chatFocused.current = focused
            game.current?.setChatFocused(focused || dialogOpen.current)
          }}
        />}
      </div>
      {dialog && (
        <dialog className={dialog.kind === 'gameBooth' || dialog.kind === 'matching' ? 'quiz-dialog' : undefined} aria-labelledby="interaction-title" ref={(element) => {
          dialogElement.current = element
          if (element && !element.open) element.showModal()
        }} onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()} onClose={() => {
          dialogOpen.current = false
          setDialog(undefined)
          game.current?.setChatFocused(false)
          focusGame()
        }}>
          <h2 id="interaction-title">{dialog.name}</h2>
          {dialog.kind === 'gameBooth' && <QuizDemo onClose={closeDialog} onAward={awardDemoTickets} />}
          {dialog.kind === 'matching' && <MatchingDemo state={matching} dispatch={dispatchMatching} />}
          {dialog.kind === 'sign' && <p>{dialog.description}</p>}
          <form className="interaction-close" method="dialog"><button type="submit">닫기</button></form>
        </dialog>
      )}
    </main>
  )
}

export default App
