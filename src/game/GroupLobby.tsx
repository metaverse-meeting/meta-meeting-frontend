import sidebarLogo from '../assets/plaza/sidebar-logo.svg'
import reportIcon from '../assets/plaza/report.svg'
import exitIcon from '../assets/plaza/exit.svg'
import { SafetyNotice } from '../ui/SafetyNotice'
import chatIcon from '../assets/plaza/chat.svg'
import locationIcon from '../assets/plaza/location.svg'
import sendIcon from '../assets/plaza/send.svg'
import { CHAT_MAX_LENGTH, readChatText } from '../metaverse/prototypeProtocol'
import { useRef, useState } from 'react'
import { AVATAR_ART } from '../assets/designAssets'
import { AVAILABILITY_LABEL, type SeatType, readLobby } from './groupLobbyDemo'
import { useScreenFocus } from '../ui/useScreenFocus'
import './groupLobby.css'

type Props = {
  lobby: ReturnType<typeof readLobby>
  campusName: string
  place: string
  remaining: number
  notice: string
  onJoin: (seat: SeatType) => void
  onCancel: () => void
  onReturnToPlaza: () => void
  onGuestLeftDemo?: () => void
  onCancelDemo?: () => void
}

// 대기실 전용 로컬 메시지 입력
function LobbyChat({ open }: { open: boolean }) {
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<string[]>([])
  const composing = useRef(false)
  const text = readChatText({ text: draft })
  return <section id="lobby-chat" className="ui-card lobby-chat" hidden={!open}>
      <h4>대기실 채팅</h4>
      <p className="ui-muted">로컬 시연 · 이 탭에만 표시</p>
      <div className="lobby-chat-log" role="log" aria-label="대기실 로컬 메시지">
        {messages.map((message, index) => <p key={index}><strong>나 </strong>{message}</p>)}
      </div>
      <form className="ui-form-row" onSubmit={(event) => {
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
export function GroupLobby({ lobby, campusName, place, remaining, notice, onJoin, onCancel, onCancelDemo, onGuestLeftDemo, onReturnToPlaza }: Props) {
  const [menu, setMenu] = useState<'chat' | 'report'>()
  const waiting = lobby.phase === 'waiting' || lobby.phase === 'countdown'
  const [seat, setSeat] = useState<SeatType>('women')
  const root = useRef<HTMLDivElement>(null)
  useScreenFocus(root, waiting ? 'waiting' : lobby.phase)

  return (
    <div className="lobby-flow" ref={root}>
      <nav className="lobby-menu" aria-label="그룹 대기실 메뉴">
        <img className="lobby-logo" src={sidebarLogo} alt="썸플" width={54} height={27} />
        <button type="button" className="ui-button" disabled={!waiting} aria-expanded={waiting && menu === 'chat'} aria-controls="lobby-chat"
          onClick={() => setMenu(menu === 'chat' ? undefined : 'chat')}><img src={chatIcon} alt="" width={24} height={24} />채팅</button>
        <div className="lobby-menu-end">
          <button type="button" className="ui-button" aria-expanded={menu === 'report'} aria-controls="lobby-support"
            onClick={() => setMenu(menu === 'report' ? undefined : 'report')}><img src={reportIcon} alt="" width={24} height={24} />신고하기</button>
          <button type="button" className="ui-button" onClick={onReturnToPlaza}><img src={exitIcon} alt="" width={24} height={24} />광장으로</button>
        </div>
      </nav>
      <div className="lobby-left">
        {waiting && <LobbyChat open={menu === 'chat'} />}
        <div id="lobby-support" className="ui-card" hidden={menu !== 'report'}><SafetyNotice initialKind="report" /></div>
      </div>
      <section className="map-panel ui-stack lobby-participation">
      <header className="ui-card lobby-place-card">
        <p><img src={locationIcon} alt="" width={20} height={20} />{campusName}</p>
        <div className="lobby-place-title"><h3>{place}</h3><span className="lobby-place-count">
          여 {lobby.seats.filter((seat) => seat.type === 'women' && seat.guest).length}/2 · 남 {lobby.seats.filter((seat) => seat.type === 'men' && seat.guest).length}/2
        </span></div>
        <details><summary>자기소개 → 밸런스 게임 → 호감 선택</summary>
          <ol><li>자기소개 2분</li><li>대화 5분씩 3회</li><li>비공개 호감 선택</li></ol>
        </details>
      </header>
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
            <ul>{lobby.seats.filter((slot) => slot.type === type).map(({ guest }, index) => (
              <li key={index} className={guest ? 'lobby-seat ui-card lobby-seat-filled' : 'lobby-seat ui-card'}>
                {guest ? <><img className="seat-avatar" src={AVATAR_ART[type]} alt="" width={64} height={80} /><strong>{guest.nickname}</strong></>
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
          onJoin(seat)
        }}>
          <fieldset className="lobby-seat-choice">
            <legend>시연 좌석 유형</legend>
            {(['women', 'men'] as const).map((type) => (
              <label key={type} className="ui-option ui-choice">
                <input type="radio" name="demo-seat" checked={seat === type} onChange={() => setSeat(type)} /> {SEAT_LABEL[type]}
              </label>
            ))}
          </fieldset>
          <div className="ui-actions"><button type="submit" className="ui-button ui-primary">그룹 참여</button></div>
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
      {(lobby.phase === 'waiting' || lobby.phase === 'countdown') &&
        <div className="ui-actions"><button type="button" className="ui-button" onClick={onCancel}>대기 취소</button>
          {lobby.phase === 'countdown' && onGuestLeftDemo && <button type="button" className="ui-button" onClick={onGuestLeftDemo}>가상 참가자 이탈</button>}
          {onCancelDemo && <button type="button" className="ui-button" onClick={onCancelDemo}>가상 그룹 취소</button>}
        </div>}
      </section>
    </div>
  )
}
