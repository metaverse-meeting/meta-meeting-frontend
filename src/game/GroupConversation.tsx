import { useEffect, useReducer, useRef, useState } from 'react'
import microphoneIcon from '../assets/plaza/microphone.svg'
import mutedIcon from '../assets/plaza/microphone-muted.svg'
import reportIcon from '../assets/plaza/report.svg'
import type { MetaverseProfile } from '../session'
import { AVATAR_ART, ONBOARDING_AVATAR_ART } from '../assets/designAssets'
import { SafetyNotice } from '../ui/SafetyNotice'
import { safetyLog } from './safetyEvents'
import { PrivateConnectionDemo } from './PrivateConnectionDemo'
import type { PairScene } from './pairScenes'
import { useScreenFocus } from '../ui/useScreenFocus'
import { GROUP_QUESTION_SETS } from './groupQuestions'
import { advanceGroup, CHOICE_LABEL, GROUP_TIMINGS, startGroupSession, isRoundEnding, TALK_ROUNDS, type GroupAction, type GroupState } from './groupSessionDemo'
import './groupConversation.css'

type Seat = { type: 'women' | 'men'; own: boolean; guest?: { nickname: string; avatar: string } }
type Props = {
  profile?: MetaverseProfile
  seats: readonly Seat[]
  campusName: string
  place: string
  pairScene?: PairScene
  speakingSeats?: readonly number[]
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
const PHASE_LABEL = { intro: '자기소개', select: '밸런스 질문', talk: '그룹 대화', finished: '그룹 대화 완료' }
const DEMO_PROFILES: readonly { major: string; age: number; mbti?: string; preference?: string }[] = [
  { major: '디자인', age: 22, mbti: 'INFP', preference: '대화가 잘 통하는 사람' },
  { major: '컴퓨터', age: 24, preference: '자기 이야기를 잘하는 사람' },
  { major: '경영', age: 23, mbti: 'ENFP' },
  { major: '체육', age: 23 },
]

// 로컬 참가자 프로필에 공개할 항목 표시
function GroupProfile({ school, index, ownProfile }: { school: string; index: number; ownProfile?: MetaverseProfile }) {
  const { major, age, mbti } = ownProfile ?? DEMO_PROFILES[index]
  const preference = ownProfile ? ownProfile.ideal : DEMO_PROFILES[index].preference
  return <><strong>{ownProfile?.school ?? school}{!ownProfile && " · 가상 프로필"}</strong><p>{major} · 만 {age}세{mbti && ' · ' + mbti}</p>
    {preference && <p>이상형 · {preference}</p>}</>
}

function clock(ms: number) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}

// 시연용 마이크 상태와 음소거 조작
function MicControls({ voice, onToggle }: { voice: VoiceStatus; onToggle: () => void }) {
  return (
    <div className="group-mic ui-actions">
      <span className="ui-muted" role="status">{VOICE_LABEL[voice.connection]} · 마이크 {voice.muted ? '음소거' : '켜기'} 시연</span>
      <button type="button" className="ui-button group-tool-button" aria-pressed={!voice.muted} onClick={onToggle}>
        <img src={voice.muted ? mutedIcon : microphoneIcon} width={24} height={24} alt="" />
        {voice.muted ? '마이크 켜기 시연' : '마이크 끄기 시연'}
      </button>
    </div>
  )
}

// 그룹 대화 타이머와 단계별 UI 연결
export function GroupConversation({ profile: ownProfile, seats, campusName, place, pairScene, speakingSeats = [], campusBackdrop, startedAt, setIndex, exitRequested, onAskExit, onStay, onExit, onPairSpace, onCancelDemo }: Props) {
  const [quick] = useState(() => import.meta.env.DEV && new URLSearchParams(window.location.search).get('groupTime') === 'quick')
  const timing = quick ? GROUP_TIMINGS.quick : GROUP_TIMINGS.standard
  const [state, dispatch] = useReducer(
    (previous: GroupState, action: GroupAction) => advanceGroup(timing, previous, action),
    startedAt, (now) => startGroupSession(now, timing),
  )
  const [profile, setProfile] = useState<number>()
  const [voice, setVoice] = useState<VoiceStatus>({ connection: 'unavailable', muted: true })
  const [interrupted, setInterrupted] = useState(false)
  const [showSupport, setShowSupport] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const exitHeading = useRef<HTMLHeadingElement>(null)
  const finished = state.phase === 'finished'
  const campusPreview = Boolean(campusBackdrop && !interrupted && !exitRequested && !showSupport &&
    !finished)
  const ownIndex = seats.findIndex((seat) => seat.own)
  const participantOrder = seats.map((_, index) => index).sort((a, b) => Number(b === ownIndex) - Number(a === ownIndex))
  function toggleMic() {
    safetyLog.record(voice.muted ? 'mic_unmuted_demo' : 'mic_muted_demo')
    setVoice({ ...voice, muted: !voice.muted })
  }
  const roundEnding = isRoundEnding(timing, state)
  const firstSpeakerSeat = state.firstSpeaker === undefined ? undefined : participantOrder[state.firstSpeaker]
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
    <div className={'group-session ui-stack' + (campusPreview ? ' group-session-preview' : '') + (finished ? ' group-session-connection' : '')} data-group-complete={finished || undefined} ref={root}>
      {interrupted && <section className="ui-status ui-stack">
        <h3 data-screen-title tabIndex={-1}>가상 상대 연결 끊김</h3>
        <p>현재 단계와 마감 시각을 유지합니다. 복구하면 진행 중인 단계가 표시됩니다.</p>
        <div className="ui-actions"><button type="button" className="ui-button ui-primary" onClick={() => setInterrupted(false)}>가상 연결 복구</button></div>
      </section>}
      <div className="group-session-content" hidden={interrupted} inert={interrupted || (finished && exitRequested)}>
      {finished ? <PrivateConnectionDemo ownProfile={ownProfile} seats={seats} profiles={DEMO_PROFILES} campusName={campusName} place={place}
        campusBackdrop={campusBackdrop} pairScene={pairScene} muted={voice.muted} onToggleMic={toggleMic} startedAt={state.time} quick={quick} interrupted={interrupted}
        onExit={onExit} onPairSpace={onPairSpace} /> : <div
        className={'group-stage' + (campusBackdrop ? ' campus-stage' : '')} data-phase={state.phase}
        style={campusBackdrop ? { backgroundImage: 'url(' + campusBackdrop + ')' } : undefined}
      >
        <p className="group-demo-label">{quick ? '개발용 압축 시간 · 자기소개 12초 / 타임 24초' : '실제 시간 기준 · 자기소개 2분 / 타임 5분'} · 로컬 데모</p>
        <div className="group-stage-head">
          <div className="group-progress">
            <h3 data-screen-title tabIndex={-1}>{PHASE_LABEL[state.phase]}</h3>
            <strong>{state.phase === 'intro' ? '대화 시작 전' : `${state.round} / ${TALK_ROUNDS}타임`}</strong>
          </div>
          <span className="group-timer" role="timer" aria-label="남은 시간">{clock(state.deadlineAt - state.time)}</span>
        </div>
        {state.phase === 'intro' && <section className="group-question group-intro-guide">
          <h4>먼저 가볍게 인사해요</h4><p>프로필을 보면서 오늘 참여한 이유를 이야기해 주세요. 순서는 없어요.</p>
        </section>}
        {state.phase === 'select' && <section className="group-question ui-stack">
          {state.voteResult && <p className="ui-muted">투표 결과 · 다음 질문 {state.voteResult.next}표 / 이어가기 {state.voteResult.keep}표</p>}
          <p className="group-question-prompt"><strong>{question.prompt}</strong></p>
          <p>원하는 답을 선택해 주세요. 시간이 끝나기 전까지 바꿀 수 있어요.</p>
          <div className="group-choices">
            {([['A', question.a], ['B', question.b], ['skip', '선택 안 함']] as const).map(([choice, label]) => (
              <button key={choice} type="button" className="ui-button ui-choice" data-choice={choice} aria-pressed={state.ownChoice === choice} onClick={() => dispatch({ type: 'choose', choice, now: performance.now() })}>
                {choice === 'skip' ? label : <><span className="group-choice-key">{choice}</span><span>{label}</span></>}
              </button>
            ))}
          </div>
        </section>}
        {state.phase === 'talk' && <section className="group-question ui-stack">
          <div className="group-question-prompt"><strong>{question.prompt}</strong></div>
          <p className="group-talk-guide">자유롭게 이야기해 봐요.</p>
          <div className="group-choices group-answer-summary">
            <p className="ui-card" data-choice="A"><span className="group-choice-key">A</span><strong>{question.a}</strong>{state.choices?.[0] === 'A' && <span className="group-own-choice">내 선택</span>}</p>
            <p className="ui-card" data-choice="B"><span className="group-choice-key">B</span><strong>{question.b}</strong>{state.choices?.[0] === 'B' && <span className="group-own-choice">내 선택</span>}</p>
          </div>
          {state.continuing && <p className="ui-status" role="status">같은 질문을 이어갑니다. 다음 질문 {state.voteResult?.next}표 / 이어가기 {state.voteResult?.keep}표</p>}
          <details className="ui-card" key={state.question}><summary>후속 질문 보기</summary><p>{question.followUp}</p></details>
        </section>}
        {roundEnding && (state.round === TALK_ROUNDS ?
          <p className="ui-status group-round-ending" role="status">대화가 끝나면 비공개 호감 선택으로 이동합니다.</p> :
          <section className="group-round-ending ui-card ui-stack" aria-label="다음 타임 투표">
            <strong>다음 타임에 어떤 이야기를 할까요?</strong>
            <div className="ui-actions">
              <button type="button" className="ui-button" disabled={Boolean(state.ownVote)} aria-pressed={state.ownVote === 'next'}
                onClick={() => dispatch({ type: 'vote', vote: 'next', now: performance.now() })}>다음 질문</button>
              <button type="button" className="ui-button" disabled={Boolean(state.ownVote)} aria-pressed={state.ownVote === 'continue'}
                onClick={() => dispatch({ type: 'vote', vote: 'continue', now: performance.now() })}>같은 질문 이어가기</button>
            </div>
            <p role="status">{state.ownVote ? '투표했습니다. 대화를 계속해 주세요.' : '대화는 계속됩니다. 동률이면 같은 질문을 이어갑니다.'}</p>
          </section>)}
        <ul className={'group-characters' + (state.choices ? ' group-characters-revealed' : '')} aria-label="그룹 참가자 자리">
          {seats.map(({ type, guest, own }, index) => {
            const choice = state.choices?.[participantOrder.indexOf(index)]
            const currentProfile = own ? ownProfile : undefined
            const nickname = currentProfile?.nickname ?? guest?.nickname ?? '빈 자리'
            return <li key={index} className="group-seat" data-choice={choice} data-speaking={speakingSeats.includes(index) || undefined}>
              {(state.phase === 'intro' || profile === index) && <div className="group-profile-card ui-card">
                <GroupProfile school={campusName} index={index} ownProfile={currentProfile} />
              </div>}
              {firstSpeakerSeat === index && <span className="group-speaker-badge" role="status">먼저 이야기</span>}
              {speakingSeats.includes(index) && <span className="group-choice-result">말하는 중</span>}
              {choice && <div className="group-choice-result">{CHOICE_LABEL[choice]}</div>}
              <button type="button" className="group-avatar ui-focus" aria-label={nickname + ' 프로필 확인'} aria-expanded={profile === index && state.phase !== 'intro'}
                disabled={state.phase === 'intro'} onClick={() => setProfile(profile === index ? undefined : index)}>
                {guest && <img className="seat-avatar" src={(currentProfile && ONBOARDING_AVATAR_ART[currentProfile.avatarId]) || AVATAR_ART[type]} alt="" width={128} height={160} />} <span className={own ? 'group-name group-name-own' : 'group-name'}>{nickname}</span>
              </button>
            </li>
          })}
        </ul>
      </div>}
      </div>
      <div className="group-session-tools">
      {!finished && !interrupted && <MicControls voice={voice} onToggle={toggleMic} />}
      <div className="ui-actions">
        {!finished && <><button type="button" className="ui-button group-tool-button" aria-expanded={showSupport} onClick={() => setShowSupport(!showSupport)}><img src={reportIcon} width={24} height={24} alt="" />신고·문의</button>
        <button type="button" className="ui-button" onClick={onAskExit}>그룹 나가기</button></>}
        {onCancelDemo && !interrupted && <button type="button" className="ui-button" onClick={() => setInterrupted(true)}>가상 연결 끊김</button>}
        {onCancelDemo && interrupted && <button type="button" className="ui-button" onClick={onCancelDemo}>가상 세션 취소</button>}
      </div>
      </div>
      {showSupport && !finished && <SafetyNotice />}
      {exitRequested && <section className="ui-card ui-stack group-exit-card" aria-labelledby="group-exit-title">
        <h3 id="group-exit-title" ref={exitHeading} tabIndex={-1}>만남을 종료할까요?</h3>
        <p>현재 로컬 데모를 종료하고 광장으로 복귀합니다.</p>
        <div className="ui-actions">
          <button type="button" className="ui-button" onClick={() => {
            onStay()
            root.current?.querySelector<HTMLElement>('[data-screen-title]')?.focus({ preventScroll: true })
          }}>계속하기</button>
          <button type="button" className="ui-button ui-accent" onClick={onExit}>종료하고 광장으로</button>
        </div>
      </section>}
    </div>
  )
}
