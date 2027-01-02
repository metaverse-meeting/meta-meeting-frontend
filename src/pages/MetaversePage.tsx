import guideCampus from '../assets/campus-ui/guide-campus.png'
import guideGroup from '../assets/campus-ui/guide-group.png'
import guidePair from '../assets/campus-ui/guide-pair.png'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { CAMPUS_ART } from '../assets/designAssets'
import { GroupConversation } from '../game/GroupConversation'
import { PAIR_SCENES } from '../game/pairScenes'
import { GroupLobby } from '../game/GroupLobby'
import { AVAILABILITY_LABEL, INITIAL_LOBBY, getGroupParticipation, readLobby, updateLobby } from '../game/groupLobbyDemo'
import { SafetyNotice } from '../ui/SafetyNotice'
import { safetyLog } from '../game/safetyEvents'
import { isSafetyDemoEnabled } from '../game/safetyDemo'
import { LOCAL_DEMO, type MetaverseProfile, type MetaverseSession } from '../session'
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

type AppDialog = { kind: 'group' | 'report' | 'support' | 'exit' | 'connections' | 'welcome'; name: string }
type CampusKey = Exclude<SpaceKey, 'plaza'>
type PlaceNotice = { campus: CampusKey; phase: 'enter' | 'place' | 'exit' }
const WELCOME_KEY = 'sseomple.plaza-guide.v1'
let welcomeSeen = false
const GUIDE_STEPS = [
  [guideCampus, '학교 장소 입장', '광장에서 마음에 드는 학교 입구로 들어가요.'],
  [guideGroup, '넷이서 밸런스 게임', '자기소개를 하고, 질문에 답하며 음성으로 이야기해요.'],
  [guidePair, '둘이서 1:1 대화', '서로 선택하면 둘이서 5분 더 이야기해요.'],
] as const

// 로컬 최초 광장 입장 여부
function shouldShowWelcome() {
  if (welcomeSeen) return false
  try { return localStorage.getItem(WELCOME_KEY) !== 'seen' } catch { return true }
}

// 첫 입장 안내 이미지와 사용 흐름
function PlazaWelcome({ onStart }: { onStart: () => void }) {
  return <div className="plaza-welcome">
    <ol>{GUIDE_STEPS.map(([art, title, description], index) => <li key={title}>
      <img src={art} width={256} height={156} alt="" />
      <div><h3><span>{index + 1}</span>{title}</h3><p>{description}</p></div>
    </li>)}</ol>
    <p className="plaza-welcome-tip"><span aria-hidden="true">ⓘ</span> 광장에서 전체 채팅이나 귓속말로 바로 이야기해도 좋아요.</p>
    <button className="ui-button ui-primary" type="button" onClick={onStart}>시작하기</button>
  </div>
}

// 메타버스 화면과 공간별 UI 연결
function MetaversePage({ session, demoProfile }: { session?: MetaverseSession; demoProfile?: MetaverseProfile }) {
  const profile = session ? session.profile : demoProfile
  const nickname = session?.user.nickname ?? demoProfile?.nickname
  const avatarId = profile?.avatarId
  const participation = getGroupParticipation(profile)
  const useStomp = Boolean(session) || import.meta.env.VITE_REALTIME_TRANSPORT === 'stomp'
  const [showCoordinates] = useState(() => new URLSearchParams(window.location.search).get('coords') === '1')
  const [showSafetyDemo] = useState(isSafetyDemoEnabled)
  const gameHost = useRef<HTMLDivElement>(null)
  const game = useRef<ReturnType<typeof createMetaverseGame>>(null)
  const multiplayer = useRef<Multiplayer>(null)
  const chatFocused = useRef(false)
  const activeSpace = useRef<SpaceKey>('plaza')
  const dialogElement = useRef<HTMLDialogElement>(null)
  const [space, setSpace] = useState<SpaceKey>('plaza')
  const [target, setTarget] = useState<Interaction>()
  const [dialog, setDialog] = useState<AppDialog | undefined>(() => LOCAL_DEMO && !useStomp && shouldShowWelcome()
    ? { kind: 'welcome', name: '썸플은 이렇게 즐겨요!' } : undefined)
  const dialogOpen = useRef(Boolean(dialog))
  const [placeNotice, setPlaceNotice] = useState<PlaceNotice>()
  const [plazaArtUnavailable, setPlazaArtUnavailable] = useState(false)
  const [position, setPosition] = useState<Position | null>(null)
  const [connection, setConnection] = useState<ConnectionInfo>({ status: 'connecting', count: 0 })
  const [panel, setPanel] = useState<'chat' | 'places'>()
  const [unread, setUnread] = useState(0)
  const [chat, setChat] = useState<ChatEntry[]>([])
  const [credentials, setCredentials] = useState<{ token: string }>()
  const groupCancelled = useRef(false)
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
    const origin = activeSpace.current
    if (origin === destination) return
    const now = performance.now()
    if (origin !== 'plaza') dispatchLobby({ type: 'leave', now })
    if (destination !== 'plaza') {
      dispatchLobby({ type: 'clearNotice' })
      setPlaceNotice({ campus: destination, phase: 'enter' })
    } else if (origin !== 'plaza') setPlaceNotice({ campus: origin, phase: 'exit' })
    activeSpace.current = destination
    setPanel(undefined)
    setUnread(0)
    setSelectedPeer(undefined)
    dispatchWhisper({ type: 'end', notice: '' })
    if (destination === 'plaza') multiplayer.current?.reconnect()
    else multiplayer.current?.disconnect()
    game.current?.enterSpace(destination)
    setChatFocus(false)
    setSpace(destination)
    focusGame()
  }, [focusGame, setChatFocus])

  useEffect(() => {
    if (!tickingLobby) return
    const interval = window.setInterval(() => {
      dispatchLobby({ type: 'tick', now: performance.now() })
    }, 150)
    return () => window.clearInterval(interval)
  }, [tickingLobby])

  useEffect(() => {
    if (!placeNotice) return
    const timer = window.setTimeout(() => setPlaceNotice(placeNotice.phase === 'enter'
      ? { ...placeNotice, phase: 'place' } : undefined), placeNotice.phase === 'enter' ? 850 : 1600)
    return () => window.clearTimeout(timer)
  }, [placeNotice])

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

  useEffect(() => {
    if (space === 'plaza' || campusLobby?.phase !== 'started' || dialog) return
    // 진행 확정 이후 그룹 모달 표시
    const frame = requestAnimationFrame(() => {
      if (activeSpace.current === space) openDialog({ kind: 'group', name: CAMPUSES_BY_KEY[space].place })
    })
    return () => cancelAnimationFrame(frame)
  }, [space, campusLobby?.phase, dialog, openDialog])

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
        const displayEntry = entry.kind === 'message' && entry.own && nickname ? { ...entry, nickname } : entry
        setChat((current) => [...current.slice(1 - CHAT_ENTRY_LIMIT), displayEntry])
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
          if (interaction.kind === 'portal') enterSpace(interaction.destination)
        },
      }, nickname ? { nickname, avatarId } : undefined)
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
  }, [checkNearby, credentials, enterSpace, requestWhisper, session, nickname, avatarId, showCoordinates, useStomp])

  // 모달 종료와 그룹 상태 및 입력 복원
  function closeDialog() {
    dialogOpen.current = false
    chatFocused.current = false
    setDialog(undefined)
    game.current?.setChatFocused(false)
    if (dialog?.kind === 'welcome') {
      welcomeSeen = true
      try { localStorage.setItem(WELCOME_KEY, 'seen') } catch { /* 현재 탭의 표시 상태 유지 */ }
    }
    if (dialog?.kind === 'group') {
      setGroupExitRequested(false)
      safetyLog.record(groupCancelled.current ? 'group_cancelled_demo' : 'session_exited')
      groupCancelled.current = false
      enterSpace('plaza')
    }
    focusGame()
  }

  const portalLobby = space === 'plaza' && !useStomp && target?.kind === 'portal' && target.destination !== 'plaza'
    ? readLobby(lobby, target.destination) : undefined

  return (
    <main className={space === 'plaza' ? 'metaverse' : 'metaverse metaverse-campus'}>
      <div
        className="plaza-game"
        ref={gameHost}
        tabIndex={0}
        aria-label={SPACES[space].name + ' 게임. 방향키 또는 WASD로 이동.'}
        onPointerDown={focusGame}
      />
      {space === 'plaza' && <nav className="plaza-sidebar" aria-label="메타버스 메뉴">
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
      </nav>}
      {space === 'plaza' && <div className="hud-top plaza-sidebar-hud">
        <div className="plaza-hud-left">
          <header className="plaza-info map-panel">
            <h1><img src={locationIcon} width={28} height={28} alt="" />{SPACES[space].name}</h1>
            <p role="status">서버 {STATUS_LABEL[connection.status]} · 접속 인원 {connection.count}명</p>
            {plazaArtUnavailable && <p className="ui-status ui-error plaza-map-error" role="alert">광장 배경을 불러오지 못했습니다. 이동과 채팅은 계속 사용할 수 있습니다.</p>}
            {connection.message && <p role="alert">{connection.message}</p>}
            {connection.action === 'retry' && <button type="button" className="connection-retry ui-button" onClick={() => multiplayer.current?.reconnect()}>다시 연결</button>}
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
            ownNickname={nickname}
            ownAvatarId={avatarId}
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
      </div>}
      {space === 'plaza' && !useStomp && <section id="plaza-places" className="plaza-places-panel map-panel" hidden={panel !== 'places' || Boolean(whisperPeer)}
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
            return <li className="ui-card place-row" data-status={campus.status} key={key}>
              <strong>{name}</strong>
              <span className="place-row-status">{campus.status === 'open' ? `모집 · 여 ${women}/2 · 남 ${men}/2` : AVAILABILITY_LABEL[campus.status]}</span>
              <div className="ui-muted">{place} · {campus.canJoin ? '포털에서 입장' :
                campus.status === 'open' && lobby.remaining === 0 ? '참여 횟수 소진' : '참여 불가'}</div>
            </li>
          })}
        </ul>
      </section>}
      <div className="hud-bottom">
        {!dialog && (target || (nearbyPeer && !whisperPeer)) && <div className="interaction-options">
          {target && <button className="interaction-hint map-panel" data-campus-entry={Boolean(portalLobby)} type="button" onClick={() => game.current?.interact()}>
            <kbd>E</kbd><span>{target.name}{portalLobby && <small>{AVAILABILITY_LABEL[portalLobby.status]} · {portalLobby.count}/4</small>}</span>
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
      {placeNotice && <div className="campus-place-notice" data-phase={placeNotice.phase} role="status">
        <span><img src={locationIcon} width={20} height={20} alt="" />{CAMPUSES_BY_KEY[placeNotice.campus].name}</span>
        <strong>{CAMPUSES_BY_KEY[placeNotice.campus].place}</strong>
        {placeNotice.phase !== 'place' && <span className="campus-place-phase">{placeNotice.phase === 'enter' ? '입장' : '종료'}</span>}
      </div>}
          {space !== 'plaza' && !groupInProgress && campusLobby && <GroupLobby key={space} lobby={campusLobby} campusName={CAMPUSES_BY_KEY[space].name} place={CAMPUSES_BY_KEY[space].place}
            onReturnToPlaza={() => enterSpace('plaza')} onChatFocus={setChatFocus} onReturnToGame={focusGame}
            onGuestLeftDemo={showSafetyDemo ? () => dispatchLobby({ type: 'guestLeftDemo', now: performance.now() }) : undefined}
            remaining={lobby.remaining} notice={lobby.notice} profile={profile} participation={participation}
            onJoin={(seat) => {
              if (participation.allowed) dispatchLobby({ type: 'join', campus: space, seat: participation.seat ?? seat, now: performance.now() })
            }}
            onCancel={() => {
              const now = performance.now()
              if (lobby.session && now < lobby.session.startsAt) safetyLog.record('group_wait_cancelled')
              dispatchLobby({ type: 'cancelWaiting', now })
            }} onCancelDemo={showSafetyDemo ? () => {
              const now = performance.now()
              if (lobby.session && now < lobby.session.startsAt) safetyLog.record('group_cancelled_demo')
              dispatchLobby({ type: 'cancelDemo', now })
            } : undefined} />}
      {dialog && (
        <Modal dialogRef={dialogElement} title={dialog.name} className={groupInProgress ? 'group-session-modal' : dialog.kind === 'welcome' ? 'plaza-welcome-modal' :
          dialog.kind === 'report' || dialog.kind === 'support' || dialog.kind === 'exit' ? 'metaverse-notice-modal' : undefined} wide={dialog.kind === 'group'}
          onRequestClose={groupInProgress ? () => setGroupExitRequested(true) : undefined}
          onClose={closeDialog}>
          {dialog.kind === 'welcome' && <PlazaWelcome onStart={closeDialog} />}
          {dialog.kind === 'report' && <SafetyNotice initialKind="report" />}
          {dialog.kind === 'support' && <SafetyNotice />}
          {dialog.kind === 'exit' && <p>이벤트 종료 연동은 준비 중입니다.</p>}
          {dialog.kind === 'connections' && <p>내 연결 조회는 준비 중입니다.</p>}
          {groupInProgress && campusLobby && lobby.session && <GroupConversation profile={profile} seats={campusLobby.seats} campusName={space === 'plaza' ? '' : CAMPUSES_BY_KEY[space].name}
            place={space === 'plaza' ? '' : CAMPUSES_BY_KEY[space].place} pairScene={space === 'plaza' ? undefined : PAIR_SCENES[space]} campusBackdrop={space === 'plaza' ? undefined : CAMPUS_ART[space]}
            startedAt={lobby.session.startsAt} setIndex={INITIAL_LOBBY.remaining - lobby.remaining - 1}
            exitRequested={groupExitRequested} onAskExit={() => setGroupExitRequested(true)} onStay={() => setGroupExitRequested(false)}
            onExit={() => dialogElement.current?.close()} onPairSpace={showPairSpace}
            onCancelDemo={showSafetyDemo ? () => {
              groupCancelled.current = true
              dialogElement.current?.close()
            } : undefined} />}
        </Modal>
      )}
    </main>
  )
}

export default MetaversePage
