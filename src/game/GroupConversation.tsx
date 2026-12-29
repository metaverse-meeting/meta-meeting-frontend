import { useEffect, useReducer, useRef, useState } from 'react'
import { AVATAR_ART } from '../assets/designAssets'
import { SafetyNotice } from '../ui/SafetyNotice'
import { safetyLog } from './safetyEvents'
import { PrivateConnectionDemo } from './PrivateConnectionDemo'
import { useScreenFocus } from '../ui/useScreenFocus'
import { GROUP_QUESTION_SETS } from './groupQuestions'
import { advanceGroup, CHOICE_LABEL, GROUP_TIMINGS, startGroupSession, TALK_ROUNDS, type GroupAction, type GroupState } from './groupSessionDemo'
import './groupConversation.css'

type Seat = { type: 'women' | 'men'; own: boolean; guest?: { nickname: string; avatar: string } }
type Props = {
  seats: readonly Seat[]
  campusBackdrop?: string
  startedAt: number
  setIndex: number
  exitRequested: boolean
  onAskExit: () => void
  onStay: () => void
  onExit: () => void
  onPairSpace: (active: boolean) => void
  onCancelDemo?: () => void
}

type VoiceStatus = { connection: 'unavailable'; muted: boolean }
const VOICE_LABEL = { unavailable: '음성 미연결' }
const PHASE_LABEL = { intro: '자기소개', select: '밸런스 질문', talk: '그룹 대화', vote: '다음 타임 투표', finished: '그룹 대화 완료' }
const DEMO_INTROS = ['가벼운 일상 이야기를 좋아해요.', '여행과 맛집 이야기에 관심 있어요.', '새로운 취향을 알아가는 게 좋아요.', '산책하며 이야기하는 걸 좋아해요.']
const QUICK = import.meta.env.DEV && new URLSearchParams(window.location.search).get('groupTime') === 'quick'
const TIMING = QUICK ? GROUP_TIMINGS.quick : GROUP_TIMINGS.standard

function clock(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

function MicControls({ voice, onToggle }: { voice: VoiceStatus; onToggle: () => void }) {
  return (
    <div className="ui-actions">
      <span className="ui-muted" role="status">{VOICE_LABEL[voice.connection]} · 마이크 {voice.muted ? '음소거' : '켜기'} 시연</span>
      <button type="button" className="ui-button" aria-pressed={!voice.muted} onClick={onToggle}>
        {voice.muted ? '마이크 켜기 시연' : '마이크 끄기 시연'}
      </button>
    </div>
  )
}

// 그룹 대화 타이머와 단계별 UI 연결
export function GroupConversation({ seats, campusBackdrop, startedAt, setIndex, exitRequested, onAskExit, onStay, onExit, onPairSpace, onCancelDemo }: Props) {
  const [state, dispatch] = useReducer(
    (previous: GroupState, action: GroupAction) => advanceGroup(TIMING, previous, action),
    startedAt, (now) => startGroupSession(now, TIMING),
  )
  const [profile, setProfile] = useState<number>()
  const [voice, setVoice] = useState<VoiceStatus>({ connection: 'unavailable', muted: true })
  const [interrupted, setInterrupted] = useState(false)
  const [showSupport, setShowSupport] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const exitHeading = useRef<HTMLHeadingElement>(null)
  const finished = state.phase === 'finished'
  const question = GROUP_QUESTION_SETS[setIndex % GROUP_QUESTION_SETS.length][state.question]
  useScreenFocus(root, exitRequested ? 'exit' : interrupted ? 'interrupted' : state.phase + ':' + state.round)

  useEffect(() => {
    if (finished) return
    const interval = window.setInterval(() => dispatch({ type: 'tick', now: performance.now() }), 125)
    return () => window.clearInterval(interval)
  }, [finished])

  useEffect(() => {
    if (exitRequested) exitHeading.current?.focus()
  }, [exitRequested])

  return (
    <div className="ui-stack" ref={root}>
      {interrupted && <section className="ui-status ui-stack">
        <h3 data-screen-title tabIndex={-1}>가상 상대 연결 끊김</h3>
        <p>현재 단계와 마감 시각을 유지합니다. 복구하면 진행 중인 단계가 표시됩니다.</p>
        <div className="ui-actions"><button type="button" className="ui-button ui-primary" onClick={() => setInterrupted(false)}>가상 연결 복구</button></div>
      </section>}
      <div hidden={interrupted} inert={interrupted}>
      {finished ? <PrivateConnectionDemo seats={seats} campusBackdrop={campusBackdrop} startedAt={state.time} quick={QUICK} interrupted={interrupted}
        onExit={onExit} onPairSpace={onPairSpace} /> : <div className="ui-stack">
        <p className="ui-status">{QUICK ? '개발용 압축 시간 · 자기소개 12초 / 타임 24초' : '실제 시간 기준 · 자기소개 2분 / 타임 5분'} · 로컬 데모</p>
        <h3 data-screen-title tabIndex={-1}>{PHASE_LABEL[state.phase]}</h3>
        <div className="group-progress">
          <strong>{state.phase === 'intro' ? '대화 시작 전' : `${state.round} / ${TALK_ROUNDS}타임`}</strong>
          <span role="timer">남은 시간 {clock(state.deadlineAt - state.time)}</span>
        </div>
        <ul className={'group-characters' + (campusBackdrop ? ' campus-stage' : '')}
          style={campusBackdrop ? { backgroundImage: 'url(' + campusBackdrop + ')' } : undefined} aria-label="그룹 참가자 자리">
          {seats.map(({ type, guest }, index) => {
            const nickname = guest?.nickname ?? '빈 자리'
            const intro = DEMO_INTROS[index]
            return <li key={index} className="ui-card">
              {state.phase === 'intro' && <div className="group-profile-card"><strong>{nickname}</strong><p>{intro}</p></div>}
              <button type="button" className="group-avatar ui-button" aria-label={nickname + ' 프로필 확인'} aria-expanded={profile === index && state.phase !== 'intro'}
                disabled={state.phase === 'intro'} onClick={() => setProfile(profile === index ? undefined : index)}>
                {guest && <img className="seat-avatar" src={AVATAR_ART[type]} alt="" width={32} height={40} />} {nickname}
              </button>
              <div className="ui-muted">{type === 'women' ? '여성 좌석' : '남성 좌석'}</div>
              {state.choices && <div>선택 <strong>{CHOICE_LABEL[state.choices[index]]}</strong></div>}
            </li>
          })}
        </ul>
        {state.phase !== 'intro' && profile !== undefined && (
          <aside className="ui-card" aria-label="참가자 프로필" role="status">
            <strong>{seats[profile]?.guest?.nickname}</strong><p>{DEMO_INTROS[profile]}</p>
          </aside>
        )}
        {state.phase === 'select' && <>
          {state.voteResult && <p className="ui-muted">투표 결과 · 다음 질문 {state.voteResult.next}표 / 이어가기 {state.voteResult.keep}표</p>}
          <p><strong>{question.prompt}</strong></p>
          <div className="group-choices">
            {([['A', question.a], ['B', question.b], ['skip', '선택 안 함']] as const).map(([choice, label]) => (
              <button key={choice} type="button" className="ui-button ui-choice" onClick={() => dispatch({ type: 'choose', choice, now: performance.now() })}>
                {choice === 'skip' ? label : choice + '. ' + label}
              </button>
            ))}
          </div>
        </>}
        {state.phase === 'talk' && <>
          <div className="ui-card"><strong>{question.prompt}</strong><p>A. {question.a}</p><p>B. {question.b}</p></div>
          {state.firstSpeaker !== undefined && <p className="ui-status" role="status">첫 발화자 · {seats[state.firstSpeaker]?.guest?.nickname}</p>}
          {state.continuing && <p className="ui-status" role="status">같은 질문을 이어갑니다. 다음 질문 {state.voteResult?.next}표 / 이어가기 {state.voteResult?.keep}표</p>}
          <details className="ui-card" key={state.question}><summary>후속 질문 보기</summary><p>{question.followUp}</p></details>
        </>}
        {state.phase === 'vote' && <>
          <p>다음 타임에 어떤 이야기를 할까요? 동률이면 같은 질문을 이어갑니다.</p>
          <div className="ui-actions">
            <button type="button" className="ui-button" onClick={() => dispatch({ type: 'vote', vote: 'next', now: performance.now() })}>다음 질문</button>
            <button type="button" className="ui-button" onClick={() => dispatch({ type: 'vote', vote: 'continue', now: performance.now() })}>같은 질문 이어가기</button>
          </div>
        </>}
      </div>}
      </div>
      {!interrupted && <MicControls voice={voice} onToggle={() => {
        safetyLog.record(voice.muted ? 'mic_unmuted_demo' : 'mic_muted_demo')
        setVoice({ ...voice, muted: !voice.muted })
      }} />}
      <div className="ui-actions">
        <button type="button" className="ui-button" aria-expanded={showSupport} onClick={() => setShowSupport(!showSupport)}>신고·문의</button>
        <button type="button" className="ui-button" onClick={onAskExit}>{finished ? '만남 나가기' : '그룹 나가기'}</button>
        {onCancelDemo && !interrupted && <button type="button" className="ui-button" onClick={() => setInterrupted(true)}>가상 연결 끊김</button>}
        {onCancelDemo && interrupted && <button type="button" className="ui-button" onClick={onCancelDemo}>가상 세션 취소</button>}
      </div>
      {showSupport && <SafetyNotice />}
      {exitRequested && <section className="ui-card ui-stack" aria-labelledby="group-exit-title">
        <h3 id="group-exit-title" ref={exitHeading} tabIndex={-1}>만남을 종료할까요?</h3>
        <p>현재 로컬 데모를 종료하고 광장으로 복귀합니다.</p>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={() => {
            onStay()
            root.current?.querySelector<HTMLElement>('[data-screen-title]')?.focus({ preventScroll: true })
          }}>계속하기</button>
          <button type="button" className="ui-button ui-primary" onClick={onExit}>종료하고 광장으로</button>
        </div>
      </section>}
    </div>
  )
}
