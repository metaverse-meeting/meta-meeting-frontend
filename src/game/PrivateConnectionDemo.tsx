import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { MetaverseProfile } from '../session'
import { AVATAR_ART, ONBOARDING_AVATAR_ART } from '../assets/designAssets'
import faceMen from '../assets/pair/face-men.png'
import faceWomen from '../assets/pair/face-women.png'
import endedArt from '../assets/pair/ended.svg'
import heartIcon from '../assets/pair/heart.svg'
import micOff from '../assets/pair/mic-off.svg'
import micOn from '../assets/pair/mic-on.svg'
import micOnIcon from '../assets/pair/mic-on-icon.svg'
import micRing from '../assets/pair/mic-ring.svg'
import reportArt from '../assets/pair/report-received.svg'
import talkIcon from '../assets/pair/talk.svg'
import locationIcon from '../assets/plaza/location.svg'
import mutedIcon from '../assets/plaza/microphone-muted.svg'
import reportIcon from '../assets/plaza/report.svg'
import sidebarLogo from '../assets/plaza/sidebar-logo.svg'
import { safetyLog } from './safetyEvents'
import { useScreenFocus } from '../ui/useScreenFocus'
import type { PairScene } from './pairScenes'
import {
  advanceConnection, CONNECTION_TIMINGS, normalizeHandle, startConnection,
  type ConnectionAction, type ConnectionConfig, type ConnectionState,
} from './connectionDemoState'
import './privateConnection.css'

type SeatType = keyof typeof AVATAR_ART
type Seat = { type: SeatType; own: boolean; guest?: { nickname: string; avatar: string } }
type Profile = { major: string; age: number; mbti?: string; preference?: string }
type Props = {
  ownProfile?: MetaverseProfile
  seats: readonly Seat[]
  profiles: readonly Profile[]
  campusName: string
  place: string
  campusBackdrop?: string
  pairScene?: PairScene
  startedAt: number
  quick: boolean
  interrupted: boolean
  muted: boolean
  onToggleMic: () => void
  onExit: () => void
  onPairSpace: (active: boolean) => void
}

const FACE_ART = { women: faceWomen, men: faceMen }
const SCENARIOS = [
  ['mutual', '상호 선택과 공개 동의'],
  ['unmatched', '연결 미성사'],
  ['decline', '연결 후 연락처 비공개'],
  ['silent', '연결 후 상대 응답 없음'],
] as const
// 호감 선택 화면의 참가자 위치(배경 대비 %)
const CANDIDATE_SPOTS = [{ x: 22.7, y: 78 }, { x: 73.9, y: 79.5 }]
const OTHER_SPOTS = [{ x: 39, y: 85.5 }, { x: 55.4, y: 87.5 }]

// 종료 예고를 잠시 보여 주는 시간
const NOTICE_VISIBLE_MS = 4000

function clock(ms: number) {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0')
}

// 픽셀 면 팝업과 취소 키 처리
function Popup({ title, art, overlap, onCancel, children }: {
  title: ReactNode; art?: ReactNode; overlap?: boolean; onCancel?: () => void; children: ReactNode
}) {
  return (
    <div className="connection-overlay">
      <div className={'connection-popup' + (overlap ? ' connection-popup-faces' : '')} role="group" aria-labelledby="connection-popup-title"
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || !onCancel || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }}>
        {art && <div className="connection-popup-art" aria-hidden="true">{art}</div>}
        <h3 id="connection-popup-title" data-screen-title tabIndex={-1}>{title}</h3>
        {children}
      </div>
    </div>
  )
}

// 팝업 그림 중앙 기준 색종이 위치와 색
type Confetti = readonly (readonly [x: number, y: number, color: string])[]
const CHOICE_CONFETTI: Confetti = [
  [-98, 28, '#ffcc57'], [-130, 68, '#76daa2'], [-86, 96, '#6fb7ff'], [-154, 44, '#ffcbdb'], [106, 100, '#ffc94d'], [158, 12, '#98cbff'],
]
const MATCH_CONFETTI: Confetti = [
  [-174, 44, '#ffcbdb'], [-162, 12, '#ffcc57'], [-178, 88, '#76daa2'], [-18, -8, '#6fb7ff'],
  [14, 68, '#ffc94d'], [158, 24, '#98cbff'], [170, 76, '#ffcbdb'], [148, -4, '#76daa2'],
]

// 얼굴 주변 색종이
function ConfettiArt({ pieces }: { pieces: Confetti }) {
  return pieces.map(([x, y, color]) => <i key={x} className="connection-confetti" style={{ left: `calc(50% + ${x}px)`, top: y, background: color }} />)
}

// 상대 얼굴과 말풍선 그림
function FaceArt({ type, icon }: { type: SeatType; icon: string }) {
  return <>
    <img src={FACE_ART[type]} alt="" width={120} height={120} />
    <span className="connection-bubble"><img src={icon} alt="" width={36} height={36} /></span>
  </>
}

// 결과를 기다리는 동안의 점 표시
function Dots() {
  return <span className="connection-dots" aria-hidden="true"><i /><i /><i /></span>
}

// 비공개 호감 선택과 1:1 대화 화면 연결
export function PrivateConnectionDemo({
  ownProfile, seats, profiles, campusName, place, campusBackdrop, pairScene, startedAt, quick, interrupted, muted, onToggleMic, onExit, onPairSpace,
}: Props) {
  const root = useRef<HTMLDivElement>(null)
  // undefined: 고르기 전, null: 선택 안 함, number: 상대 자리
  const [target, setTarget] = useState<number | null>()
  const [scenario, setScenario] = useState<ConnectionConfig['scenario']>('mutual')
  const [reporting, setReporting] = useState(false)
  const [step, setStep] = useState<'ask' | 'handle' | 'end'>('ask')
  const [handle, setHandle] = useState('')
  const [consent, setConsent] = useState(false)
  const [formError, setFormError] = useState<'handle' | 'consent'>()
  const mySeat = seats.find((seat) => seat.own)
  const ownNickname = ownProfile?.nickname ?? mySeat?.guest?.nickname
  const ownAvatar = ownProfile && ONBOARDING_AVATAR_ART[ownProfile.avatarId]
  const candidates = seats.flatMap(({ type, own, guest }, id) => !own && guest && type !== mySeat?.type ? [{ id, type, nickname: guest.nickname }] : [])
  const others = seats.flatMap(({ type, own, guest }, id) => guest && type === mySeat?.type ? [{ id, type, own, nickname: (own && ownNickname) || guest.nickname }] : [])
  const timing = quick ? CONNECTION_TIMINGS.quick : CONNECTION_TIMINGS.standard
  const config = { timing, candidates: candidates.map(({ id }) => id), scenario }
  const [state, dispatch] = useReducer(
    (previous: ConnectionState, action: ConnectionAction) => advanceConnection(config, previous, action),
    startedAt, (now) => startConnection(now, config),
  )
  const { phase } = state
  const timed = 'deadlineAt' in state
  const left = timed ? state.deadlineAt - state.now : 0
  const partner = candidates.find(({ id }) => id === target)
  const name = partner?.nickname ?? ''
  const reportOpen = reporting && (phase === 'pair' || phase === 'decide')
  const choosing = phase === 'ballot' && target !== undefined
  const inBallot = phase === 'ballot' || phase === 'ballotSent' || phase === 'unmatched'
  const waiting = phase === 'ballotSent' || phase === 'matched' || phase === 'consentSent'
  const scene = pairScene ?? { image: campusBackdrop, partnerX: 43.6, ownX: 57.7, feetY: 76 }
  const invalidHandle = Boolean(handle && !normalizeHandle(handle))
  const handleError = invalidHandle ? '영문, 숫자, 마침표, 밑줄만 쓸 수 있어요' : formError === 'handle' ? '인스타그램 ID를 입력해 주세요' : undefined
  useScreenFocus(root, [phase, choosing, reportOpen, phase === 'decide' && step].join(':'))

  useEffect(() => {
    if (!timed) return
    const interval = window.setInterval(() => dispatch({ type: 'tick', now: performance.now(), interrupted }), 125)
    return () => window.clearInterval(interval)
  }, [interrupted, timed])

  // 안내 화면을 잠시 보여준 뒤 1:1 공간으로 이동
  useEffect(() => {
    if (phase !== 'matched' || interrupted) return
    const timeout = window.setTimeout(() => {
      onPairSpace(true)
      dispatch({ type: 'enterPair', now: performance.now() })
    }, timing.move)
    return () => window.clearTimeout(timeout)
  }, [phase, interrupted, timing, onPairSpace])

  useEffect(() => {
    if (phase === 'ballotSent') safetyLog.record('ballot_submitted_demo')
    if (phase === 'consentSent') safetyLog.record('consent_submitted_demo')
  }, [phase])

  useEffect(() => () => onPairSpace(false), [onPairSpace])

  // 이동 안내에서 배경과 얼굴이 늦게 뜨지 않도록 미리 불러오기
  useEffect(() => {
    for (const src of [pairScene?.image, faceMen, faceWomen]) if (src) new Image().src = src
  }, [pairScene])

  function clearHandle() {
    setHandle('')
    setConsent(false)
    setFormError(undefined)
  }

  const popup = reportOpen ? (
    <Popup title={`${name}님을 신고할까요?`} onCancel={() => setReporting(false)}>
      <p>신고하면 1:1 대화가 바로 끝나요.<br />연락처는 서로에게 공개되지 않아요.</p>
      <div className="connection-buttons">
        <button type="button" className="connection-button" onClick={() => setReporting(false)}>취소</button>
        <button type="button" className="connection-button connection-button-strong" onClick={() => {
          clearHandle()
          dispatch({ type: 'report', now: performance.now() })
        }}>신고하고 대화 끝내기</button>
      </div>
    </Popup>
  ) : choosing ? (
    <Popup overlap={Boolean(partner)} art={partner && <><ConfettiArt pieces={CHOICE_CONFETTI} /><FaceArt type={partner.type} icon={heartIcon} /></>}
      title={partner ? `${name}님을 선택할까요?` : '이번에는 선택하지 않을까요?'} onCancel={() => setTarget(undefined)}>
      <p>제출하면 바꿀 수 없어요.</p>
      <div className="connection-buttons">
        <button type="button" className="connection-button" onClick={() => setTarget(undefined)}>다시 고르기</button>
        <button type="button" className={'connection-button ' + (partner ? 'connection-button-accent' : 'connection-button-strong')}
          onClick={() => dispatch({ type: 'submitBallot', target, now: performance.now() })}>{partner ? '선택하기' : '선택하지 않기'}</button>
      </div>
    </Popup>
  ) : phase === 'unmatched' ? (
    <Popup title="아쉽게도 이번 만남은 끝났어요" art={<img src={endedArt} alt="" width={76} height={56} />}>
      <p>{state.reason === 'timeout' && <>선택 시간이 끝났어요.<br /></>}광장에서 새로운 만남을 이어갈 수 있어요.</p>
      <div className="connection-buttons"><button type="button" className="connection-button connection-button-strong" onClick={onExit}>광장으로 돌아가기</button></div>
    </Popup>
  ) : phase === 'decide' && partner && step === 'ask' ? (
    <Popup overlap art={<FaceArt type={partner.type} icon={talkIcon} />} title={<>{name}님과 앞으로도{' '}<br />더 알아가고 싶나요?</>}>
      <p>서로 원할 때만 인스타그램이 공개돼요.<br />남은 시간 {clock(left)}</p>
      <div className="connection-buttons">
        <button type="button" className="connection-button" onClick={() => setStep('end')}>여기까지 할게요</button>
        <button type="button" className="connection-button connection-button-accent" onClick={() => setStep('handle')}>알아가고 싶어요</button>
      </div>
    </Popup>
  ) : phase === 'decide' && step === 'end' ? (
    <Popup title="여기까지 할까요?" onCancel={() => setStep('ask')}>
      <p>제출하면 바꿀 수 없어요.<br />상대에게는 결과만 안내돼요.<br />남은 시간 {clock(left)}</p>
      <div className="connection-buttons">
        <button type="button" className="connection-button" onClick={() => setStep('ask')}>돌아가기</button>
        <button type="button" className="connection-button connection-button-strong" onClick={() => {
          clearHandle()
          dispatch({ type: 'keepPrivate', now: performance.now() })
        }}>확정하기</button>
      </div>
    </Popup>
  ) : phase === 'decide' ? (
    <Popup title={<>내 인스타그램 ID를{' '}<br />입력해 주세요</>} onCancel={() => setStep('ask')}>
      <form className="connection-form" noValidate onKeyDown={(event) => {
        if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) event.preventDefault()
      }} onSubmit={(event) => {
        event.preventDefault()
        if (!normalizeHandle(handle)) return setFormError('handle')
        if (!consent) return setFormError('consent')
        dispatch({ type: 'allowShare', handle, confirmed: consent, now: performance.now() })
        clearHandle()
      }}>
        <label htmlFor="connection-handle">인스타그램 ID <small>시연용</small></label>
        <div className="connection-field" data-invalid={Boolean(handleError) || undefined}>
          <input id="connection-handle" type="text" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={31}
            placeholder="@ 없이 입력" value={handle} aria-invalid={Boolean(handleError)} aria-describedby={handleError && 'connection-handle-error'}
            onChange={(event) => {
              setHandle(event.target.value)
              setFormError(undefined)
            }} />
          <span role="timer" aria-label="남은 시간">{clock(left)}</span>
        </div>
        {handleError && <p id="connection-handle-error" className="connection-error" role="alert">{handleError}</p>}
        <label className="connection-consent">
          <input type="checkbox" checked={consent} onChange={(event) => {
            setConsent(event.target.checked)
            setFormError(undefined)
          }} />
          <span>둘 다 동의한 경우에만 {name}님에게 공개되고, 상대가 확인한 뒤에는 되돌릴 수 없다는 점을 확인했어요.</span>
        </label>
        {formError === 'consent' && <p className="connection-error" role="alert">제출하려면 ID 공개에 동의해 주세요</p>}
        <div className="connection-buttons">
          <button type="button" className="connection-button connection-button-back" onClick={() => setStep('ask')}>이전</button>
          <button type="submit" className="connection-button connection-button-accent">제출하기</button>
        </div>
      </form>
    </Popup>
  ) : phase === 'released' && partner && mySeat ? (
    <Popup overlap title="인스타 공유가 완료되었어요!" art={<>
      <ConfettiArt pieces={MATCH_CONFETTI} />
      <img src={FACE_ART[partner.type]} alt="" width={120} height={120} />
      <img className="connection-heart" src={heartIcon} alt="" width={48} height={48} />
      <img src={FACE_ART[mySeat.type]} alt="" width={120} height={120} />
    </>}>
      <strong className="connection-contact">@{state.contact}</strong>
      <p>시연용 ID예요. 화면을 나가면 사라져요.</p>
      <div className="connection-buttons"><button type="button" className="connection-button connection-button-strong" onClick={onExit}>광장으로</button></div>
    </Popup>
  ) : phase === 'private' && state.reason === 'reported' ? (
    <Popup title="1:1 대화를 마쳤어요" art={<img src={reportArt} alt="" width={48} height={56} />}>
      <p>연락처는 공개되지 않았어요.<br />시연 화면이라 신고는 실제로 접수되지 않았어요.</p>
      <div className="connection-buttons"><button type="button" className="connection-button connection-button-strong" onClick={onExit}>광장으로 돌아가기</button></div>
    </Popup>
  ) : phase === 'private' ? (
    <Popup title="아쉽게도 이번 만남은 끝났어요" art={<img src={endedArt} alt="" width={76} height={56} />}>
      <p>오늘 함께한 시간은 즐거우셨나요?<br />서로의 연락처는 공개되지 않았어요.</p>
      <div className="connection-buttons"><button type="button" className="connection-button connection-button-strong" onClick={onExit}>광장으로 돌아가기</button></div>
    </Popup>
  ) : undefined
  const covered = Boolean(popup) || waiting

  return (
    <section className="connection-flow" ref={root} aria-label="로컬 비공개 연결 시연">
      <div className={'connection-scene' + (waiting ? ' connection-scene-blurred' : '')} inert={covered}>
        {inBallot ? <div className="connection-ballot">
          <div className="connection-stage">
            {campusBackdrop && <img className="connection-stage-art" src={campusBackdrop} alt="" />}
            <div className="connection-ballot-shade" />
            {[...candidates.map((seat, index) => ({ ...seat, own: false, dim: false, ...CANDIDATE_SPOTS[index] })),
              ...others.map((seat, index) => ({ ...seat, dim: true, ...OTHER_SPOTS[index] }))].map(({ id, type, nickname, own, dim, x, y }) => (
              <div key={id} className="connection-walker" data-dim={dim || undefined} aria-hidden="true"
                style={{ left: x + '%', top: y + '%' }}>
                <img src={(own && ownAvatar) || AVATAR_ART[type]} alt="" width={64} height={80} />
                <span className={own ? 'connection-tag-own' : undefined}>{nickname}{own && ' (나)'}</span>
              </div>
            ))}
          </div>
          <div className="connection-ballot-content">
            <header>
              <h3 data-screen-title={covered ? undefined : true} tabIndex={-1}>더 알아가고 싶은 한 명을 골라 주세요</h3>
              <p>서로 고른 경우에만 알려드려요 · <span role="timer" aria-label="남은 시간">{clock(phase === 'ballot' ? left : 0)}</span></p>
            </header>
            <ul className="connection-candidates">
              {candidates.map(({ id, type, nickname }) => {
                const profile = profiles[id]
                return <li key={id}><button type="button" aria-label={nickname + '님 선택'} aria-describedby={'connection-intro-' + id} onClick={() => setTarget(id)}>
                  <span className="connection-candidate-face"><img src={AVATAR_ART[type]} alt="" width={80} height={100} /><strong>{nickname}</strong></span>
                  <span id={'connection-intro-' + id} className="connection-candidate-intro">
                    {profile && <span>{campusName} · {profile.major}<br />{profile.age}세{profile.mbti && ' · ' + profile.mbti}</span>}
                    {profile?.preference && <q>{profile.preference}이 좋아요!</q>}
                  </span>
                </button></li>
              })}
            </ul>
            <button type="button" className="connection-skip" onClick={() => setTarget(null)}>이번에는 선택하지 않을래요</button>
          </div>
          <label className="connection-demo-tools">로컬 데모{quick && ' · 압축 시간'}{' '}
            <select aria-label="가상 결과 시나리오" value={scenario} onChange={(event) => {
              const next = SCENARIOS.find(([key]) => key === event.target.value)
              if (next) setScenario(next[0])
            }}>
              {SCENARIOS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div> : <div className="connection-pair">
          <div className="connection-stage" style={{ '--focus': (scene.partnerX + scene.ownX) / 200 } as CSSProperties}>
            {scene.image && <img className={'connection-stage-art' + (pairScene ? ' connection-stage-zoom' : '')} src={scene.image} alt="" />}
            {partner && mySeat?.guest && [
              { type: partner.type, nickname: name, own: false, x: scene.partnerX },
              { type: mySeat.type, nickname: ownNickname, own: true, x: scene.ownX },
            ].map(({ type, nickname, own, x }) => <div key={own ? 'own' : 'partner'} className="connection-person" style={{ left: x + '%', top: scene.feetY + '%' }}>
              <span className={'connection-tag' + (own ? ' connection-tag-own' : '')}><i className="connection-sound" aria-hidden="true" /><span className="connection-tag-name">{nickname}</span>{own && '(나)'}</span>
              <img src={(own && ownAvatar) || AVATAR_ART[type]} alt="" />
            </div>)}
          </div>
          <nav className="connection-sidebar" aria-label="1:1 대화 메뉴">
            <img src={sidebarLogo} alt="썸플" width={54} height={27} />
            <button type="button" onClick={() => {
              safetyLog.record('report_opened')
              setReporting(true)
            }}><img src={reportIcon} alt="" width={24} height={24} />신고하기</button>
          </nav>
          <div className="connection-status">
            <div className="connection-place">
              <p><img src={locationIcon} alt="" width={20} height={20} />{campusName}</p>
              <div><h3 data-screen-title={covered ? undefined : true} tabIndex={-1}>{place}</h3><span>1:1 대화 중</span></div>
            </div>
            <span className="connection-clock" role="timer" aria-label="남은 대화 시간">{clock(phase === 'pair' ? left : 0)}</span>
          </div>
          <div className="connection-notice" role="status">
            {phase === 'pair' && left <= timing.notice && left > timing.notice - NOTICE_VISIBLE_MS && <p>{timing.notice / 1000}초 뒤 대화가 끝나요</p>}
          </div>
          <div className="connection-mic">
            <button type="button" aria-pressed={!muted} aria-label="내 마이크" onClick={onToggleMic}>
              {muted ? <img src={micOff} alt="" width={96} height={96} /> : <>
                <img src={micRing} alt="" width={96} height={96} /><img src={micOn} alt="" width={88} height={88} /></>}
              <span><img src={muted ? mutedIcon : micOnIcon} alt="" width={muted ? 24 : 36} height={muted ? 24 : 36} />{muted ? '꺼짐' : '켜짐'}</span>
            </button>
            <p data-on={!muted || undefined}>{muted ? '마이크가 꺼져 있어요' : '마이크가 켜져 있어요'}</p>
          </div>
          <p className="connection-demo-tools">로컬 데모{quick && ' · 압축 시간'} · 음성 미연결</p>
        </div>}
      </div>
      {waiting && <div className="connection-overlay connection-waiting">
        {phase === 'matched' && partner && mySeat ? <>
          <div className="connection-moving" aria-hidden="true">
            <img src={FACE_ART[partner.type]} alt="" width={120} height={120} /><Dots /><img src={FACE_ART[mySeat.type]} alt="" width={120} height={120} />
          </div>
          <h3 data-screen-title tabIndex={-1}>둘만의 공간으로 이동하고 있어요</h3>
          <p>잠시만 기다려 주세요.<br />{name}님과의 1:1 대화를 준비하고 있어요.</p>
        </> : <>
          <Dots />
          <h3 data-screen-title tabIndex={-1}>상대의 선택을 기다리고 있어요</h3>
          <p>{phase === 'consentSent' ? <>남은 시간 {clock(left)}<br />둘 다 원할 때만 연락처가 공개돼요.</> : '서로 고른 경우에만 알려드려요.'}</p>
        </>}
      </div>}
      {popup}
    </section>
  )
}
