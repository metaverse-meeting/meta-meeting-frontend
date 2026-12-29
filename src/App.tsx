import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { Modal } from './ui/Modal'
import { ChatPanel } from './chat/ChatPanel'
import { WhisperPanel } from './chat/WhisperPanel'
import { EMPTY_WHISPER, updateWhisper, type WhisperPeer } from './chat/whisperDemo'
import { createMetaverseGame } from './metaverse/createMetaverseGame'
import { createMultiplayer, type ChatEntry, type ConnectionInfo, type Multiplayer } from './metaverse/createMultiplayer'
import { createStompMultiplayer } from './metaverse/createStompMultiplayer'
import { CAMPUSES_BY_KEY, SPACES, type SpaceKey, type Interaction } from './metaverse/spaces'
import { CAMPUSES } from './metaverse/roundPlaza'
import { TouchPad } from './metaverse/TouchPad'
import type { Position } from './metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const USE_STOMP = import.meta.env.VITE_REALTIME_TRANSPORT === 'stomp'
const CHAT_ENTRY_LIMIT = 100
const LOCAL_GROUP_LIMIT = 3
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
  const [dialog, setDialog] = useState<Exclude<Interaction, { kind: 'portal' }> | { kind: 'places' | 'report'; name: string }>()
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [credentials, setCredentials] = useState<{ token: string }>()

  const [nearbyPeer, setNearbyPeer] = useState<WhisperPeer>()
  const [selectedPeer, setSelectedPeer] = useState<WhisperPeer>()
  const [selectedNearby, setSelectedNearby] = useState(false)
  const [whisper, dispatchWhisper] = useReducer(updateWhisper, EMPTY_WHISPER)
  const whisperPeer = whisper.session?.peer ?? selectedPeer

  const setChatFocus = useCallback((focused: boolean) => {
    chatFocused.current = focused
    game.current?.setChatFocused(focused || dialogOpen.current)
  }, [])

  const focusGame = useCallback(() => {
    gameHost.current?.focus({ preventScroll: true })
  }, [])

  const checkNearby = useCallback((peer: WhisperPeer) => game.current?.isPeerNearby(peer.id) ?? false, [])

  const requestWhisper = useCallback((peer: WhisperPeer) => {
    const nearby = checkNearby(peer)
    setSelectedPeer(peer)
    setSelectedNearby(nearby)
    dispatchWhisper({ type: 'request', peer, direction: 'outgoing', nearby, now: performance.now() })
  }, [checkNearby])

  function openReport(name: string) {
    if (dialogOpen.current) return
    dialogOpen.current = true
    game.current?.setChatFocused(true)
    setDialog({ kind: 'report', name })
  }

  useEffect(() => {
    if (!whisperPeer) return
    const interval = window.setInterval(() => {
      const nearby = checkNearby(whisperPeer)
      setSelectedNearby(nearby)
      dispatchWhisper({ type: 'observe', nearby, now: performance.now() })
    }, 200)
    return () => window.clearInterval(interval)
  }, [checkNearby, whisperPeer])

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
        onNearbyPeer: setNearbyPeer,
        onSelectPeer: (peer) => {
          setSelectedPeer(peer)
          setSelectedNearby(checkNearby(peer))
        },
        onWhisper: requestWhisper,
        onInteract: (interaction) => {
          if (interaction.kind === 'portal') {
            activeSpace.current = interaction.destination
            setSelectedPeer(undefined)
            dispatchWhisper({ type: 'end', notice: '' })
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
  }, [checkNearby, credentials, focusGame, requestWhisper])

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
          ) : <p role="status">{CAMPUSES_BY_KEY[space].place} · 모집 상태 미연동</p>}
          {SHOW_COORDINATES && position && <p>좌표 X {position.x}, Y {position.y}</p>}
        </header>
        {!USE_STOMP && <div className="place-menu">
          <p>남은 그룹 참여 <strong>{LOCAL_GROUP_LIMIT}회</strong> <small>로컬 기준</small></p>
          <button type="button" onClick={() => {
            if (dialogOpen.current) return
            dialogOpen.current = true
            game.current?.setChatFocused(true)
            setDialog({ kind: 'places', name: '대학별 장소 현황' })
          }}>장소 현황</button>
        </div>}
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
        {!dialog && (target || (nearbyPeer && !whisperPeer)) && <div className="interaction-options">
          {target && <button className="interaction-hint" type="button" onClick={() => game.current?.interact()}>
            <kbd>E</kbd><span>{target.name}</span>
          </button>}
          {nearbyPeer && !whisperPeer && (
            <button className="interaction-hint" type="button" onClick={() => requestWhisper(nearbyPeer)}>
              <kbd>Q</kbd><span>{nearbyPeer.nickname}에게 귓속말 시연</span>
            </button>
          )}
        </div>}
        <TouchPad onDirection={(pointer, direction) => game.current?.setTouchDirection(pointer, direction)} />
        {space === 'plaza' && <ChatPanel
          connected={connection.status === 'connected'}
          entries={chat}
          demoReplies={!USE_STOMP}
          onReport={openReport}
          onSend={(draft) => multiplayer.current?.sendChat(draft) ?? Promise.resolve('disconnected')}
          onReturnToGame={focusGame}
          onFocusChange={setChatFocus}
        />}
      </div>
      {space === 'plaza' && whisperPeer && <WhisperPanel peer={whisperPeer} nearby={selectedNearby} checkNearby={checkNearby} state={whisper}
        dispatch={dispatchWhisper} onFocusChange={setChatFocus} onReturnToGame={focusGame} onClose={() => {
          dispatchWhisper({ type: 'end', notice: '' })
          setSelectedPeer(undefined)
          focusGame()
        }} onReport={openReport} />}
      {dialog && (
        <Modal dialogRef={dialogElement} title={dialog.kind === 'report' ? '신고 안내' : dialog.name} wide={dialog.kind === 'places'} onClose={() => {
          dialogOpen.current = false
          chatFocused.current = false
          setDialog(undefined)
          game.current?.setChatFocused(false)
          focusGame()
        }}>
          {dialog.kind === 'places' && <div className="ui-stack">
            <p className="ui-status">모집·자리 정보는 이벤트 서버 연결 후 표시됩니다.</p>
            <ul className="place-list ui-stack">
              {CAMPUSES.map(({ key, name, place }) => (
                <li className="ui-card" key={key}>
                  <strong>{name}</strong><div>{place} · <span className="ui-muted">모집 상태 미연동</span></div>
                </li>
              ))}
            </ul>
          </div>}
          {dialog.kind === 'report' && <p>{dialog.name}에 대한 신고 안내입니다. 신고 접수는 서버 연동 뒤 제공됩니다.</p>}
          {dialog.kind === 'sign' && <p>{dialog.description}</p>}
        </Modal>
      )}
    </main>
  )
}

export default App
