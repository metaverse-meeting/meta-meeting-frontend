import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { CAMPUS_ART } from '../assets/designAssets'
import { GroupConversation } from '../game/GroupConversation'
import { PAIR_SCENES } from '../game/pairScenes'
import { GroupLobby } from '../game/GroupLobby'
import { AVAILABILITY_LABEL, INITIAL_LOBBY, readLobby, updateLobby } from '../game/groupLobbyDemo'
import { SafetyNotice } from '../ui/SafetyNotice'
import { safetyLog } from '../game/safetyEvents'
import { isSafetyDemoEnabled } from '../game/safetyDemo'
import { LOCAL_DEMO, type MetaverseSession } from '../session'
import { Modal } from '../ui/Modal'
import { ChatPanel } from '../chat/ChatPanel'
import { WhisperPanel } from '../chat/WhisperPanel'
import './metaverse.css'
import '../ui/plaza.css'
import sidebarLogo from '../assets/plaza/sidebar-logo.svg'
import exitIcon from '../assets/plaza/exit.svg'
import chatIcon from '../assets/plaza/chat.svg'
import closeIcon from '../assets/plaza/reply-close.svg'
import placesIcon from '../assets/plaza/places.svg'
import locationIcon from '../assets/plaza/location.svg'
import quotaHeart from '../assets/plaza/quota-heart.svg'
import { EMPTY_WHISPER, updateWhisper, type WhisperPeer } from '../chat/whisperDemo'
import { createMetaverseGame } from '../metaverse/createMetaverseGame'
import { createMultiplayer, type ChatEntry, type ConnectionInfo, type Multiplayer } from '../metaverse/createMultiplayer'
import { createStompMultiplayer } from '../metaverse/createStompMultiplayer'
import { CAMPUSES_BY_KEY, SPACES, type SpaceKey, type Interaction } from '../metaverse/spaces'
import { CAMPUSES } from '../metaverse/roundPlaza'
import { TouchPad } from '../metaverse/TouchPad'
import type { Position } from '../metaverse/prototypeProtocol'

const SERVER_URL = import.meta.env.VITE_PROTOTYPE_SOCKET_URL || 'http://127.0.0.1:3001'
const CHAT_ENTRY_LIMIT = 100
const STATUS_LABEL = {
  connecting: '연결 중',
  connected: '연결됨',
  disconnected: '연결 끊김',
}

type AppDialog = Exclude<Interaction, { kind: 'portal' }> | { kind: 'report' | 'support' | 'exit' | 'connections'; name: string }

// 메타버스 화면과 공간별 UI 연결
function MetaversePage({ session }: { session?: MetaverseSession }) {
  const useStomp = Boolean(session) || import.meta.env.VITE_REALTIME_TRANSPORT === 'stomp'
  const [showCoordinates] = useState(() => new URLSearchParams(window.location.search).get('coords') === '1')
  const [showSafetyDemo] = useState(isSafetyDemoEnabled)
  const gameHost = useRef<HTMLDivElement>(null)
  const game = useRef<ReturnType<typeof createMetaverseGame>>(null)
  const multiplayer = useRef<Multiplayer>(null)
  const chatFocused = useRef(false)
  const activeSpace = useRef<SpaceKey>('plaza')
  const dialogOpen = useRef(false)
  const dialogElement = useRef<HTMLDialogElement>(null)
  const [space, setSpace] = useState<SpaceKey>('plaza')
  const [target, setTarget] = useState<Interaction>()
  const [dialog, setDialog] = useState<AppDialog>()
  const [plazaArtUnavailable, setPlazaArtUnavailable] = useState(false)
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })
  const [panel, setPanel] = useState<'chat' | 'places'>()
  const [unread, setUnread] = useState(0)
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [credentials, setCredentials] = useState<{ token: string }>()
  const groupCancelled = useRef(false)
  const groupCloseTime = useRef<number>(undefined)
  const [groupExitRequested, setGroupExitRequested] = useState(false)
  const [lobby, dispatchLobby] = useReducer(updateLobby, INITIAL_LOBBY)
  const campusLobby = space === 'plaza' ? undefined : readLobby(lobby, space)
  const groupInProgress = dialog?.kind === 'group' && campusLobby?.phase === 'started'
  const tickingLobby = !!lobby.session && lobby.now < lobby.session.startsAt

  const [nearbyPeer, setNearbyPeer] = useState<WhisperPeer>()
  const [selectedPeer, setSelectedPeer] = useState<WhisperPeer>()
  const [selectedNearby, setSelectedNearby] = useState(false)
  const [whisper, dispatchWhisper] = useReducer(updateWhisper, EMPTY_WHISPER)
  const whisperWasOpen = useRef(false)
  const whisperPeer = whisper.session?.peer ?? selectedPeer

  const setChatFocus = useCallback((focused: boolean) => {
    chatFocused.current = focused
    game.current?.setChatFocused(focused || dialogOpen.current)
  }, [])

  const focusGame = useCallback(() => {
    gameHost.current?.focus({ preventScroll: true })
  }, [])

  const showPairSpace = useCallback((active: boolean) => game.current?.setPairView(active), [])

  const checkNearby = useCallback((peer: WhisperPeer) => game.current?.isPeerNearby(peer.id) ?? false, [])

  const requestWhisper = useCallback((peer: WhisperPeer) => {
    const nearby = checkNearby(peer)
    setSelectedPeer(peer)
    setSelectedNearby(nearby)
    dispatchWhisper({ type: 'request', peer, direction: 'outgoing', nearby, now: performance.now() })
  }, [checkNearby])

  // 포털과 그룹 복귀의 공통 공간 전환
  const enterSpace = useCallback((destination: SpaceKey) => {
    activeSpace.current = destination
    setPanel(undefined)
    setUnread(0)
    setSelectedPeer(undefined)
    dispatchWhisper({ type: 'end', notice: '' })
    if (destination === 'plaza') multiplayer.current?.reconnect()
    else multiplayer.current?.disconnect()
    game.current?.enterSpace(destination)
    chatFocused.current = false
    setSpace(destination)
    focusGame()
  }, [focusGame])

  useEffect(() => {
    if (!tickingLobby) return
    const interval = window.setInterval(() => {
      if (dialogElement.current?.open) dispatchLobby({ type: 'tick', now: performance.now() })
    }, 150)
    return () => window.clearInterval(interval)
  }, [tickingLobby])

  // 사이드바 패널 전환과 입력 포커스 복원
  function togglePanel(next: 'chat' | 'places') {
    setChatFocus(false)
    setPanel(panel === next ? undefined : next)
    if (panel === next) focusGame()
  }

  // 모달 표시 및 Phaser 입력 잠금
  const openDialog = useCallback((next: AppDialog) => {
    if (dialogOpen.current) return
    dialogOpen.current = true
    game.current?.setChatFocused(true)
    setDialog(next)
  }, [])

  function openSupport(kind: 'report' | 'support') {
    if (dialogOpen.current) return
    if (kind === 'report') safetyLog.record('report_opened')
    openDialog({ kind, name: kind === 'report' ? '신고 안내' : '신고·문의' })
  }

  useEffect(() => {
    if (whisperWasOpen.current && !whisper.session) safetyLog.record('whisper_ended')
    whisperWasOpen.current = Boolean(whisper.session)
  }, [whisper.session])

  useEffect(() => {
    if (!whisperPeer) return
    const interval = window.setInterval(() => {
      const nearby = checkNearby(whisperPeer)
      setSelectedNearby(nearby)
      const world = multiplayer.current?.getWorld()
      const interrupted = !world?.self ? 'self' : !world.peers.has(whisperPeer.id) ? 'peer' : undefined
      dispatchWhisper({ type: 'observe', nearby, interrupted, now: performance.now() })
    }, 200)
    return () => window.clearInterval(interval)
  }, [checkNearby, whisperPeer])

  useEffect(() => {
    const host = gameHost.current
    if (!host) return

    let disposed = false
    let failed = false
    let pageLeaving = false
    const onConnection = (info: ConnectionInfo) => {
      if (disposed) return
      setConnection(info)
      if (activeSpace.current !== 'plaza' || pageLeaving) return
      if (info.status === 'disconnected' && !failed) {
        failed = true
        safetyLog.record('connection_failed')
      } else if (info.status === 'connected' && failed) {
        failed = false
        safetyLog.record('connection_restored')
      }
    }
    // StrictMode 중복 초기화 방지
    const frame = requestAnimationFrame(() => {
      const onChatEntry = (entry: ChatEntry) => {
        if (activeSpace.current !== 'plaza') return
        setChat((current) => [...current.slice(1 - CHAT_ENTRY_LIMIT), entry])
        if (entry.kind === 'message') game.current?.showChatBubble(entry)
      }
      multiplayer.current = useStomp
        ? createStompMultiplayer({
          brokerURL: import.meta.env.VITE_STOMP_WS_URL || 'ws://localhost:8080/ws',
          apiURL: import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080/api/v1',
          getAccessToken: session?.getAccessToken ?? (() => credentials?.token),
          onConnection,
          onChatEntry,
        })
        : createMultiplayer(SERVER_URL, onConnection, onChatEntry)
      game.current = createMetaverseGame(host, (nextPosition) => {
        if (showCoordinates && !disposed) setPosition(nextPosition)
      }, multiplayer.current, useStomp ? undefined : {
        onTarget: setTarget,
        onPlazaArtUnavailable: () => { if (!disposed) setPlazaArtUnavailable(true) },
        onNearbyPeer: setNearbyPeer,
        onSelectPeer: (peer) => {
          setSelectedPeer(peer)
          setSelectedNearby(checkNearby(peer))
        },
        onWhisper: requestWhisper,
        onInteract: (interaction) => {
          if (interaction.kind === 'portal') {
            enterSpace(interaction.destination)
          } else {
            if (interaction.kind === 'group') dispatchLobby({ type: 'clearNotice' })
            openDialog(interaction)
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
    const disconnect = () => {
      pageLeaving = true
      multiplayer.current?.disconnect()
    }
    const reconnect = (event: PageTransitionEvent) => {
      pageLeaving = false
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
  }, [checkNearby, credentials, enterSpace, openDialog, requestWhisper, session, showCoordinates, useStomp])

  // 그룹 대기 모달 종료 요청 시각 보존
  function requestGroupClose() {
    groupCloseTime.current = performance.now()
    dialogElement.current?.close()
  }

  // 모달 종료와 그룹 상태 및 입력 복원
  function closeDialog() {
    dialogOpen.current = false
    chatFocused.current = false
    setDialog(undefined)
    game.current?.setChatFocused(false)
    if (dialog?.kind === 'group') {
      setGroupExitRequested(false)
      const now = groupCloseTime.current ?? performance.now()
      groupCloseTime.current = undefined
      dispatchLobby({ type: 'leave', now })
      if (lobby.session && now >= lobby.session.startsAt) {
        safetyLog.record(groupCancelled.current ? 'group_cancelled_demo' : 'session_exited')
        enterSpace('plaza')
      } else if (lobby.session) {
        safetyLog.record('group_wait_cancelled')
      }
      groupCancelled.current = false
    }
    focusGame()
  }

  return (
    <main className={space === 'plaza' ? 'metaverse' : 'metaverse metaverse-campus'}>
      <div
        className="plaza-game"
        ref={gameHost}
        tabIndex={0}
        aria-label={SPACES[space].name + ' 게임. 방향키 또는 WASD로 이동.'}
        onPointerDown={focusGame}
      />
      <nav className="plaza-sidebar" aria-label="메타버스 메뉴">
        <img className="plaza-sidebar-logo" src={sidebarLogo} alt="썸플" />
        <div className="plaza-sidebar-main">
          {space === 'plaza' && <button type="button" aria-expanded={panel === 'chat'} aria-controls="plaza-chat"
            onClick={() => togglePanel('chat')}>
            <img src={chatIcon} width={24} height={24} alt="" />전체 채팅
            {unread > 0 && <span className="plaza-unread" aria-label={`미확인 답글 ${unread}건`} role="status">{unread > 99 ? '99+' : unread}</span>}
          </button>}
          {!useStomp && <button type="button" aria-expanded={panel === 'places'} aria-controls="plaza-places"
            onClick={() => togglePanel('places')}><img src={placesIcon} width={24} height={24} alt="" />대화 현황</button>}
        </div>
        <div className="plaza-sidebar-end">
          <button type="button" onClick={() => openDialog({ kind: 'connections', name: '내 연결' })}>
            <img src={quotaHeart} width={24} height={24} alt="" />내 연결
          </button>
          <button type="button" onClick={() => openSupport('support')}>신고·문의</button>
          <button type="button" onClick={() => openDialog({ kind: 'exit', name: '광장 종료' })}>
            <img src={exitIcon} width={24} height={24} alt="" />종료
          </button>
        </div>
      </nav>
      <div className="hud-top plaza-sidebar-hud">
        <div className="plaza-hud-left">
          <header className="plaza-info map-panel">
            <h1><img src={locationIcon} width={28} height={28} alt="" />{SPACES[space].name}</h1>
            {space === 'plaza' ? (
              <>
                <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
                {plazaArtUnavailable && <p className="ui-status ui-error plaza-map-error" role="alert">광장 배경을 불러오지 못했습니다. 이동과 채팅은 계속 사용할 수 있습니다.</p>}
                {connection.message && <p role="alert">{connection.message}</p>}
                {connection.action === 'retry' && <button type="button" className="connection-retry ui-button" onClick={() => multiplayer.current?.reconnect()}>다시 연결</button>}
              </>
            ) : <p role="status">{CAMPUSES_BY_KEY[space].place} · {campusLobby && AVAILABILITY_LABEL[campusLobby.status]} (데모)</p>}
            {!useStomp && <p className="plaza-quota">
              <span>남은 그룹 대화 <small>데모</small></span>
              <span className="plaza-quota-hearts" role="img" aria-label={`남은 그룹 참여 ${lobby.remaining}회`}>
                {Array.from({ length: INITIAL_LOBBY.remaining }, (_, index) => (
                  <img key={index} src={quotaHeart} width={20} height={20} alt="" className={index < lobby.remaining ? undefined : 'quota-used'} />
                ))}
              </span>
            </p>}
            {showCoordinates && position && <p>좌표 X {position.x}, Y {position.y}</p>}
          </header>
          {space === 'plaza' && <ChatPanel
            expanded={panel === 'chat'}
            covered={Boolean(dialog || whisperPeer)}
            onOpen={() => setPanel('chat')}
            onClose={() => togglePanel('chat')}
            onUnreadChange={setUnread}
            connected={connection.status === 'connected'}
            entries={chat}
            demoReplies={!useStomp}
            onReport={() => openSupport('report')}
            onSend={(draft) => multiplayer.current?.sendChat(draft) ?? Promise.resolve('disconnected')}
            onReturnToGame={focusGame}
            onFocusChange={setChatFocus}
          />}
        </div>
        {LOCAL_DEMO && useStomp && !session && (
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
      {!useStomp && <section id="plaza-places" className="plaza-places-panel map-panel" hidden={panel !== 'places' || Boolean(whisperPeer)}
        aria-labelledby="plaza-places-title" onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) togglePanel('places')
        }}>
        <header className="chat-heading"><h2 id="plaza-places-title">대화 현황</h2>
          <button className="ui-button plaza-panel-close" type="button" aria-label="대화 현황 닫기" onClick={() => togglePanel('places')}>
            <img src={closeIcon} width={20} height={20} alt="" />
          </button>
        </header>
        <p className="ui-muted">학교별 모집 현황 · 데모</p>
        <ul className="place-list ui-stack">
          {CAMPUSES.map(({ key, name, place }) => {
            const campus = readLobby(lobby, key)
            const women = campus.seats.filter((seat) => seat.type === 'women' && seat.guest).length
            const men = campus.seats.filter((seat) => seat.type === 'men' && seat.guest).length
            return <li className="ui-card place-row" key={key}>
              <strong>{name}</strong>
              <span className="place-row-status">{campus.status === 'open' ? `여 ${women}/2 · 남 ${men}/2` : AVAILABILITY_LABEL[campus.status]}</span>
              <div className="ui-muted">{place} · {campus.canJoin ? '포털에서 입장' :
                campus.status === 'open' && lobby.remaining === 0 ? '참여 횟수 소진' : '참여 불가'}</div>
            </li>
          })}
        </ul>
      </section>}
      <div className="hud-bottom">
        {!dialog && (target || (nearbyPeer && !whisperPeer)) && <div className="interaction-options">
          {target && <button className="interaction-hint map-panel" type="button" onClick={() => game.current?.interact()}>
            <kbd>E</kbd><span>{target.name}</span>
          </button>}
          {nearbyPeer && !whisperPeer && (
            <button className="interaction-hint map-panel" type="button" onClick={() => requestWhisper(nearbyPeer)}>
              <kbd>Q</kbd><span>{nearbyPeer.nickname}에게 귓속말 시연</span>
            </button>
          )}
        </div>}
        <TouchPad onDirection={(pointer, direction) => game.current?.setTouchDirection(pointer, direction)} />
      </div>
      {space === 'plaza' && whisperPeer && <WhisperPanel peer={whisperPeer} nearby={selectedNearby} checkNearby={checkNearby} state={whisper}
        dispatch={dispatchWhisper} onFocusChange={setChatFocus} onReturnToGame={focusGame} onClose={() => {
          dispatchWhisper({ type: 'end', notice: '' })
          setSelectedPeer(undefined)
          focusGame()
        }} onReport={() => openSupport('report')} />}
      {dialog && (
        <Modal dialogRef={dialogElement} title={dialog.name} className={groupInProgress ? 'group-session-modal' : dialog.kind === 'group' ? 'group-lobby-modal' :
          dialog.kind === 'report' || dialog.kind === 'support' || dialog.kind === 'exit' ? 'metaverse-notice-modal' : undefined} wide={dialog.kind === 'group'}
          onRequestClose={dialog.kind === 'group' ? groupInProgress ? () => setGroupExitRequested(true) : requestGroupClose : undefined}
          onClose={closeDialog}>
          {dialog.kind === 'report' && <SafetyNotice initialKind="report" />}
          {dialog.kind === 'support' && <SafetyNotice />}
          {dialog.kind === 'exit' && <p>이벤트 종료 연동은 준비 중입니다.</p>}
          {dialog.kind === 'connections' && <p>내 연결 조회는 준비 중입니다.</p>}
          {groupInProgress && campusLobby && lobby.session && <GroupConversation seats={campusLobby.seats} campusName={space === 'plaza' ? '' : CAMPUSES_BY_KEY[space].name}
            place={space === 'plaza' ? '' : CAMPUSES_BY_KEY[space].place} pairScene={space === 'plaza' ? undefined : PAIR_SCENES[space]} campusBackdrop={space === 'plaza' ? undefined : CAMPUS_ART[space]}
            startedAt={lobby.session.startsAt} setIndex={INITIAL_LOBBY.remaining - lobby.remaining - 1}
            exitRequested={groupExitRequested} onAskExit={() => setGroupExitRequested(true)} onStay={() => setGroupExitRequested(false)}
            onExit={() => dialogElement.current?.close()} onPairSpace={showPairSpace}
            onCancelDemo={showSafetyDemo ? () => {
              groupCancelled.current = true
              dialogElement.current?.close()
            } : undefined} />}
          {dialog.kind === 'group' && !groupInProgress && space !== 'plaza' && campusLobby && <GroupLobby lobby={campusLobby} campusName={CAMPUSES_BY_KEY[space].name} place={CAMPUSES_BY_KEY[space].place}
            onReturnToPlaza={() => { requestGroupClose(); enterSpace('plaza') }}
            onGuestLeftDemo={showSafetyDemo ? () => dispatchLobby({ type: 'guestLeftDemo', now: performance.now() }) : undefined}
            remaining={lobby.remaining} notice={lobby.notice}
            onJoin={(seat) => dispatchLobby({ type: 'join', campus: space, seat, now: performance.now() })}
            onCancel={() => {
              const now = performance.now()
              if (lobby.session && now < lobby.session.startsAt) safetyLog.record('group_wait_cancelled')
              dispatchLobby({ type: 'cancelWaiting', now })
            }} onCancelDemo={showSafetyDemo ? () => {
              const now = performance.now()
              if (lobby.session && now < lobby.session.startsAt) safetyLog.record('group_cancelled_demo')
              dispatchLobby({ type: 'cancelDemo', now })
            } : undefined} />}
          {dialog.kind === 'sign' && <p>{dialog.description}</p>}
        </Modal>
      )}
    </main>
  )
}

export default MetaversePage
