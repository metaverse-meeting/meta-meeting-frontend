import { useEffect, useReducer, useRef, useState } from 'react'
import { AVATAR_ART } from '../assets/designAssets'
import { safetyLog } from './safetyEvents'
import { useScreenFocus } from '../ui/useScreenFocus'
import {
  advanceConnection, CONNECTION_TIMINGS, normalizeHandle, startConnection,
  type ConnectionAction, type ConnectionConfig, type ConnectionState,
} from './connectionDemoState'
import './privateConnection.css'

type Character = { nickname: string; avatar: string }
type Props = { seats: readonly { type: keyof typeof AVATAR_ART; own: boolean; guest?: Character }[]; campusBackdrop?: string; startedAt: number; quick: boolean; interrupted: boolean; onExit: () => void; onPairSpace: (active: boolean) => void }

const SCENARIOS = [
  ['mutual', '상호 선택과 공개 동의'],
  ['unmatched', '연결 미성사'],
  ['decline', '연결 후 연락처 비공개'],
  ['silent', '연결 후 상대 응답 없음'],
] as const

const TITLES: Record<ConnectionState['phase'], string> = {
  ballot: '비공개 호감 선택',
  ballotSent: '결과를 기다리고 있습니다',
  unmatched: '이번 만남이 끝났습니다',
  matched: '서로 더 알아가고 싶어 해요',
  pair: '1:1 공간',
  decide: '최종 연결 의사',
  consentSent: '연락처 공개 결과 대기',
  released: '연락처가 공개됐습니다',
  private: '연락처는 비공개로 유지됩니다',
}

function remaining(state: Extract<ConnectionState, { now: number }>) {
  const total = Math.ceil(Math.max(0, state.deadlineAt - state.now) / 1000)
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')
}

// 비공개 선택과 1:1 시연 화면 연결
export function PrivateConnectionDemo({ seats, campusBackdrop, startedAt, quick, interrupted, onExit, onPairSpace }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const [target, setTarget] = useState<number | null>()
  const [confirming, setConfirming] = useState(false)
  const [scenario, setScenario] = useState<ConnectionConfig['scenario']>('mutual')
  const [handle, setHandle] = useState('')
  const [consent, setConsent] = useState(false)
  const candidates = seats.flatMap(({ own, guest }, index) => !own && guest ? [{ id: index, type: seats[index].type, ...guest }] : [])
  const config = {
    timing: quick ? CONNECTION_TIMINGS.quick : CONNECTION_TIMINGS.standard,
    candidates: candidates.map(({ id }) => id),
    scenario,
  }
  const [state, dispatch] = useReducer(
    (previous: ConnectionState, action: ConnectionAction) => advanceConnection(config, previous, action),
    startedAt, (now) => startConnection(now, config),
  )
  const timed = 'deadlineAt' in state
  const partner = 'peer' in state ? seats[state.peer]?.guest : undefined
  const mySeat = seats.find((seat) => seat.own)
  const theirSeat = 'peer' in state ? seats[state.peer] : undefined
  useScreenFocus(root, state.phase + (state.phase === 'ballot' && confirming ? ':confirm' : ''))

  useEffect(() => {
    if (!timed) return
    const interval = window.setInterval(() => dispatch({ type: 'tick', now: performance.now(), interrupted }), 125)
    return () => window.clearInterval(interval)
  }, [interrupted, timed])

  useEffect(() => {
    if (state.phase === 'ballotSent') safetyLog.record('ballot_submitted_demo')
    if (state.phase === 'consentSent') safetyLog.record('consent_submitted_demo')
  }, [state.phase])

  useEffect(() => () => onPairSpace(false), [onPairSpace])

  function submitBallot() {
    if (target === undefined || !confirming) return
    dispatch({ type: 'submitBallot', target, now: performance.now() })
  }

  return (
    <section className="connection-flow ui-stack" ref={root} aria-label="로컬 비공개 연결 시연">
      <h3 data-screen-title tabIndex={-1}>{confirming && state.phase === 'ballot' ? '선택 제출 확인' : TITLES[state.phase]}</h3>
      <p className="ui-muted">로컬 연결 데모 · {quick ? '개발용 압축 시간' : '실제 시간 기준'}</p>
      {timed && <p className="group-timer" role="timer" aria-label="남은 시간">{remaining(state)}</p>}
      {state.phase === 'ballot' && (confirming ? <>
        <p>{target === null ? '선택 없음' : candidates.find(({ id }) => id === target)?.nickname}으로 제출합니다. 제출 후에는 변경이 불가합니다.</p>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={() => setConfirming(false)}>선택으로 돌아가기</button>
          <button type="button" className="ui-button ui-primary" onClick={submitBallot}>선택 제출</button>
        </div>
      </> : <>
        <p>한 명 또는 선택 없음을 고르세요. 서로 선택한 두 사람에게만 연결 결과를 표시합니다.</p>
        <label className="connection-scenario">가상 결과 시나리오{' '}
          <select className="ui-input" value={scenario} onChange={(event) => {
            const next = SCENARIOS.find(([key]) => key === event.target.value)
            if (next) setScenario(next[0])
          }}>
            {SCENARIOS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <fieldset className="connection-ballot ui-stack">
          <legend>호감 선택</legend>
          {candidates.map(({ id, nickname, type }) => <label key={id} className="ui-option ui-choice connection-candidate">
            <input type="radio" name="private-ballot" checked={target === id} onChange={() => setTarget(id)} />
            <img className="seat-avatar" src={AVATAR_ART[type]} alt="" width={64} height={80} /><strong>{nickname}</strong>
          </label>)}
          <label className="ui-option ui-choice"><input type="radio" name="private-ballot" checked={target === null} onChange={() => setTarget(null)} /> 선택 없음</label>
        </fieldset>
        <div className="ui-actions"><button type="button" className="ui-button ui-primary" disabled={target === undefined}
          onClick={() => setConfirming(true)}>제출 확인</button></div>
      </>)}
      {state.phase === 'ballotSent' && <p className="ui-status" role="status">비공개 선택을 제출했습니다.</p>}
      {state.phase === 'matched' && <div className="ui-stack">
        <p>{partner?.nickname} 님과 상호 선택이 확인됐습니다.</p>
        <div className="ui-actions"><button type="button" className="ui-button ui-primary"
          onClick={() => {
            onPairSpace(true)
            dispatch({ type: 'enterPair', now: performance.now() })
          }}>1:1 공간 이동</button></div>
      </div>}
      {state.phase === 'pair' && <>
        <div className={'pair-room ui-card' + (campusBackdrop ? ' campus-stage' : '')} aria-label="시연 1:1 공간"
          style={campusBackdrop ? { backgroundImage: 'url(' + campusBackdrop + ')' } : undefined}>
          {[mySeat, theirSeat].map((seat) => seat?.guest && <p className="ui-card" key={seat.own ? 'self' : 'partner'}>
            <img className="seat-avatar" src={AVATAR_ART[seat.type]} alt="" width={128} height={160} />
            <span className={seat.own ? 'group-name group-name-own' : 'group-name'}>{seat.guest.nickname}</span>
          </p>)}
        </div>
        <p role="status">음성 미연결 · {quick ? '12초 압축 타이머' : '5분 대화 타이머'} 시연</p>
      </>}
      {state.phase === 'decide' && <form className="ui-stack" onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault()
      }} onSubmit={(event) => {
        event.preventDefault()
        if (!consent || !normalizeHandle(handle)) return
        dispatch({ type: 'allowShare', handle, confirmed: consent, now: performance.now() })
        setHandle('')
        setConsent(false)
      }}>
        <p>두 사람이 동의하면 연락처를 서로에게만 표시합니다.</p>
        <label className="connection-handle">시연용 인스타그램 ID
          <input className="ui-input" type="text" inputMode="text" autoComplete="off" autoCapitalize="none" maxLength={31}
            value={handle} aria-invalid={Boolean(handle && !normalizeHandle(handle))}
            aria-describedby={handle && !normalizeHandle(handle) ? 'connection-handle-error' : undefined}
            onChange={(event) => setHandle(event.target.value)} />
        </label>
        {handle && !normalizeHandle(handle) && <p id="connection-handle-error" className="ui-status ui-error">영문·숫자·마침표·밑줄을 1~30자 입력해 주세요.</p>}
        <label className="ui-option"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /> 상호 동의 시 내 시연용 ID 공개에 동의합니다.</label>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={() => {
            setHandle('')
            setConsent(false)
            dispatch({ type: 'keepPrivate', now: performance.now() })
          }}>비공개 유지</button>
          <button type="submit" className="ui-button ui-primary" disabled={!consent || !normalizeHandle(handle)}>공개 동의 제출</button>
        </div>
      </form>}
      {state.phase === 'consentSent' && <p role="status">동의를 제출했습니다. 공개 결과를 기다리고 있습니다.</p>}
      {state.phase === 'released' && <p className="ui-status ui-success">상호 동의 · 상대의 시연용 ID <strong>@{state.contact}</strong></p>}
      {state.phase === 'unmatched' && <p>{state.reason === 'timeout' ? '선택 시간이 끝났습니다.' : '이번에는 상호 연결이 없었습니다.'}</p>}
      {state.phase === 'private' && <p>{state.reason === 'timeout' ? '연결 의사 확인 시간이 끝났습니다.' : '공개 조건이 충족되지 않았습니다.'}</p>}
      {(state.phase === 'unmatched' || state.phase === 'private' || state.phase === 'released') &&
        <div className="ui-actions"><button type="button" className="ui-button ui-primary" onClick={onExit}>광장 복귀</button></div>}
    </section>
  )
}
