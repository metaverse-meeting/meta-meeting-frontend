import stepIntro from '../assets/campus-ui/step-intro.png'
import stepQuestion from '../assets/campus-ui/step-question.png'
import stepChoice from '../assets/campus-ui/step-choice.png'
import collapseIcon from '../assets/plaza/collapse.svg'
import sidebarLogo from '../assets/plaza/sidebar-logo.svg'
import reportIcon from '../assets/plaza/report.svg'
import exitIcon from '../assets/plaza/exit.svg'
import { SafetyNotice } from '../ui/SafetyNotice'
import chatIcon from '../assets/plaza/chat.svg'
import locationIcon from '../assets/plaza/location.svg'
import sendIcon from '../assets/plaza/send.svg'
import { CHAT_MAX_LENGTH, readChatText } from '../metaverse/prototypeProtocol'
import { useEffect, useRef, useState } from 'react'
import type { MetaverseProfile } from '../session'
import { AVATAR_ART, getChatFace, ONBOARDING_AVATAR_ART } from '../assets/designAssets'
import { AVAILABILITY_LABEL, type SeatType, readLobby, type getGroupParticipation } from './groupLobbyDemo'
import './groupLobby.css'

type Props = {
  profile?: MetaverseProfile
  participation: ReturnType<typeof getGroupParticipation>
  lobby: ReturnType<typeof readLobby>
  campusName: string
  place: string
  remaining: number
  notice: string
  onJoin: (seat: SeatType) => void
  onCancel: () => void
  onReturnToPlaza: () => void
  onChatFocus: (focused: boolean) => void
  onReturnToGame: () => void
  onGuestLeftDemo?: () => void
  onCancelDemo?: () => void
}

// 대기실 전용 로컬 메시지 입력
function LobbyChat({ profile, open, onClose, onChatFocus, onReturnToGame }: {
  profile?: MetaverseProfile; open: boolean; onClose: () => void; onChatFocus: Props['onChatFocus']; onReturnToGame: Props['onReturnToGame']
}) {
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<string[]>([])
  const composing = useRef(false)
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open && log.current) log.current.scrollTop = log.current.scrollHeight }, [messages, open])
  const text = readChatText({ text: draft })
  return <section id="lobby-chat" className="ui-card lobby-chat" hidden={!open}>
      <header className="lobby-chat-heading">
        <h4><img src={chatIcon} width={24} height={24} alt="" />채팅</h4>
        <button className="ui-button" type="button" aria-label="대기실 채팅 닫기" onClick={onClose}>
          <img src={collapseIcon} width={20} height={20} alt="" />
        </button>
      </header>
      <p className="ui-muted">로컬 시연 · 이 탭에만 표시</p>
      <div ref={log} className="lobby-chat-log" role="log" aria-label="대기실 로컬 메시지">
        {messages.map((message, index) => <p key={index}><strong>{profile ? <><img className="chat-avatar" src={getChatFace(32, profile.avatarId)} alt="" width={32} height={32} /> {profile.nickname} (나) </> : "나 "}</strong>{message}</p>)}
      </div>
      <form className="ui-form-row" onFocus={() => onChatFocus(true)} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onChatFocus(false)
      }} onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape' && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !composing.current) onReturnToGame()
      }} onKeyUp={(event) => event.stopPropagation()} onSubmit={(event) => {
        event.preventDefault()
        if (composing.current || !text) return
        setMessages((previous) => [...previous, text])
        setDraft('')
      }}>
        <input className="ui-input" placeholder="메시지를 입력하세요" aria-label="대기실 메시지" maxLength={CHAT_MAX_LENGTH}
          value={draft} onChange={(event) => setDraft(event.target.value)}
          onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
          onBlur={() => { composing.current = false }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.repeat || composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
              event.preventDefault()
            }
          }} />
        <button className="ui-button ui-primary" type="submit" aria-label="전송" disabled={!text}><img src={sendIcon} alt="" width={24} height={24} /></button>
      </form>
  </section>
}

const SEAT_LABEL = { women: '여성', men: '남성' }

// 대학별 그룹 좌석과 대기 조작 표시
export function GroupLobby({ profile, participation, lobby, campusName, place, remaining, notice, onJoin, onCancel, onCancelDemo, onGuestLeftDemo, onReturnToPlaza, onChatFocus, onReturnToGame }: Props) {
  const [menu, setMenu] = useState<'chat' | 'report'>()
  const waiting = lobby.phase === 'waiting' || lobby.phase === 'countdown'
  const [seat, setSeat] = useState<SeatType>('women')
  function closeMenu() {
    onChatFocus(false)
    setMenu(undefined)
    onReturnToGame()
  }

  const women = lobby.seats.filter((slot) => slot.type === 'women' && slot.guest).length
  const men = lobby.seats.filter((slot) => slot.type === 'men' && slot.guest).length

  return (
    <div className="lobby-flow">
      <nav className="lobby-menu" aria-label="그룹 대기실 메뉴">
        <img className="lobby-logo" src={sidebarLogo} alt="썸플" width={54} height={27} />
        <button type="button" className="ui-button" aria-expanded={menu === 'chat'} aria-controls="lobby-chat"
          onClick={() => menu === 'chat' ? closeMenu() : setMenu('chat')}><img src={chatIcon} alt="" width={24} height={24} />채팅</button>
        <div className="lobby-menu-end">
          <button type="button" className="ui-button" aria-expanded={menu === 'report'} aria-controls="lobby-support"
            onClick={() => { onChatFocus(false); if (menu === 'report') closeMenu(); else setMenu('report') }}><img src={reportIcon} alt="" width={24} height={24} />신고하기</button>
          <button type="button" className="ui-button" onClick={onReturnToPlaza}><img src={exitIcon} alt="" width={24} height={24} />광장으로</button>
        </div>
      </nav>
      <div className="lobby-left">
        <LobbyChat profile={profile} open={menu === 'chat'} onClose={closeMenu} onChatFocus={onChatFocus} onReturnToGame={onReturnToGame} />
        <div id="lobby-support" className="ui-card" hidden={menu !== 'report'}><SafetyNotice initialKind="report" /></div>
      </div>
      <aside className="lobby-column" aria-label="캠퍼스 그룹 참여">
        <section className="map-panel lobby-place-card">
          <p><img src={locationIcon} alt="" width={20} height={20} />{campusName}</p>
          <div className="lobby-place-title"><h2>{place}</h2><span className="lobby-place-count" data-full={lobby.count === 4}>
            여 {women}/2 · 남 {men}/2
          </span></div>
          <details><summary><span className="lobby-flow-short">자기소개 → 밸런스 게임 → 호감 선택</span>
            <span className="lobby-flow-long">대화는 이렇게 진행돼요</span><img src={collapseIcon} width={20} height={20} alt="" />
          </summary>
            <ol className="lobby-steps">
              <li><img src={stepIntro} alt="" width={74} height={48} /><strong>자기소개</strong><span>2분</span></li>
              <li><img src={stepQuestion} alt="" width={74} height={48} /><strong>밸런스 게임</strong><span>5분씩 3개</span></li>
              <li><img src={stepChoice} alt="" width={74} height={48} /><strong>호감 선택</strong><span>30초</span></li>
            </ol>
          </details>
        </section>
        <section className="map-panel ui-stack lobby-participation">
      <p className="ui-muted">실제 그룹 대화에는 마이크가 필요합니다. 현재 음성은 연결되지 않습니다.</p>
      <p className="ui-status">로컬 그룹 대기 데모 · 남은 일일 참여 <strong>{remaining}회</strong></p>
      <h3 data-screen-title tabIndex={-1}>{
          lobby.phase === 'countdown' ? '곧 시작합니다' :
            lobby.phase === 'waiting' ? '그룹 대기' : AVAILABILITY_LABEL[lobby.status]
      }</h3>
      <ul className="lobby-seats" aria-label="그룹 좌석">
        {(['women', 'men'] as const).map((type) => (
          <li key={type} className="lobby-seat-section">
            <strong>{SEAT_LABEL[type]} {lobby.seats.filter((slot) => slot.type === type && slot.guest).length}/2</strong>
            <ul>{lobby.seats.filter((slot) => slot.type === type).map(({ guest, own }, index) => (
              <li key={index} className={guest ? 'lobby-seat ui-card lobby-seat-filled' : 'lobby-seat ui-card'}>
                {guest ? <><img className="seat-avatar" src={(own && profile && ONBOARDING_AVATAR_ART[profile.avatarId]) || AVATAR_ART[type]} alt="" width={64} height={80} /><strong>{own && profile ? profile.nickname : guest.nickname}</strong></>
                  : <><span className="lobby-empty-seat" aria-hidden="true" /><span>빈 자리</span></>}
              </li>
            ))}</ul>
          </li>
        ))}
      </ul>
      {notice && <p className="ui-status" role="status">{notice}</p>}
      {lobby.phase === 'idle' && (lobby.canJoin ? (
        <form className="ui-stack" onSubmit={(event) => {
          event.preventDefault()
          if (participation.allowed) onJoin(participation.seat ?? seat)
        }}>
          {!participation.seat && <fieldset className="lobby-seat-choice">
            <legend>시연 좌석 유형</legend>
            {(['women', 'men'] as const).map((type) => (
              <label key={type} className="ui-option ui-choice">
                <input type="radio" name="demo-seat" checked={seat === type} onChange={() => setSeat(type)} /> {SEAT_LABEL[type]}
              </label>
            ))}
          </fieldset>}
          {!participation.allowed && <p className="ui-status ui-warning">마이크 점검에서 소리가 확인되어야 그룹 대화에 참여할 수 있어요.</p>}
          <div className="ui-actions"><button type="submit" className="ui-button ui-primary" disabled={!participation.allowed}>그룹 참여</button></div>
        </form>
      ) : (
        <p className="ui-status ui-warning" role="status">{
          lobby.status !== 'open' ? ({
            running: '그룹이 진행 중입니다.',
            full: '네 좌석이 모두 찼습니다.',
            closed: '이 장소의 이벤트가 마감됐습니다.',
          })[lobby.status] : '남은 일일 참여 횟수가 없습니다.'
        }</p>
      ))}
      {lobby.phase === 'waiting' && <p role="status">{lobby.count}/4명 · 대기 {lobby.waitingSeconds}초 · 네 명이 모이면 3초 뒤 시작합니다.</p>}
      {lobby.phase === 'countdown' && <p className="ui-status" role="timer">{lobby.seconds}초 뒤 그룹 대화를 시작합니다.</p>}
      {waiting &&
        <div className="ui-actions"><button type="button" className="ui-button" onClick={onCancel}>대기 취소</button>
          {lobby.phase === 'countdown' && onGuestLeftDemo && <button type="button" className="ui-button" onClick={onGuestLeftDemo}>가상 참가자 이탈</button>}
          {onCancelDemo && <button type="button" className="ui-button" onClick={onCancelDemo}>가상 그룹 취소</button>}
        </div>}
        </section>
      </aside>
    </div>
  )
}
