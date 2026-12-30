import { useRef, useState } from 'react'
import { AVATAR_ART } from '../assets/designAssets'
import { AVAILABILITY_LABEL, type SeatType, readLobby } from './groupLobbyDemo'
import { useScreenFocus } from '../ui/useScreenFocus'
import './groupLobby.css'

type Props = {
  lobby: ReturnType<typeof readLobby>
  remaining: number
  notice: string
  onJoin: (seat: SeatType) => void
  onCancel: () => void
  onCancelDemo?: () => void
}

const SEAT_LABEL = { women: '여성', men: '남성' }

// 대학별 그룹 좌석과 대기 조작 표시
export function GroupLobby({ lobby, remaining, notice, onJoin, onCancel, onCancelDemo }: Props) {
  const [seat, setSeat] = useState<SeatType>('women')
  const root = useRef<HTMLDivElement>(null)
  useScreenFocus(root, lobby.phase)

  return (
    <div className="ui-stack" ref={root}>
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
      {lobby.phase === 'waiting' && <p role="status">{lobby.count}/4명 · 네 명이 모이면 카운트다운을 시작합니다.</p>}
      {lobby.phase === 'countdown' && <p className="ui-status" role="timer">{lobby.seconds}초 뒤 그룹 대화를 시작합니다.</p>}
      {(lobby.phase === 'waiting' || lobby.phase === 'countdown') &&
        <div className="ui-actions"><button type="button" className="ui-button" onClick={onCancel}>대기 취소</button>
          {onCancelDemo && <button type="button" className="ui-button" onClick={onCancelDemo}>가상 그룹 취소</button>}
        </div>}
    </div>
  )
}
