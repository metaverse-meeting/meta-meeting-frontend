export type Choice = 'A' | 'B' | 'skip'
type Vote = 'next' | 'continue'
export type Timing = { intro: number; select: number; talk: number; vote: number }

export const GROUP_TIMINGS = {
  standard: { intro: 120_000, select: 15_000, talk: 300_000, vote: 30_000 },
  quick: { intro: 12_000, select: 8000, talk: 24_000, vote: 12_000 },
} satisfies Record<string, Timing>

export const TALK_ROUNDS = 3
export const CHOICE_LABEL = { A: 'A', B: 'B', skip: '선택 안 함' }

export type GroupState = {
  phase: 'intro' | 'select' | 'talk' | 'finished'
  time: number
  deadlineAt: number
  round: number
  question: number
  ownChoice?: Choice
  choices?: readonly [Choice, Choice, Choice, Choice]
  firstSpeaker?: number
  continuing: boolean
  ownVote?: Vote
  voteResult?: { next: number; keep: number }
}

export type GroupAction =
  | { type: 'tick'; now: number }
  | { type: 'choose'; choice: Choice; now: number }
  | { type: 'vote'; vote: Vote; now: number }

export function startGroupSession(now: number, timing: Timing): GroupState {
  return { phase: 'intro', time: now, deadlineAt: now + timing.intro, round: 1, question: 0, continuing: false }
}

export function isRoundEnding(timing: Timing, state: GroupState, now = state.time) {
  return state.phase === 'talk' && now >= state.deadlineAt - timing.vote && now < state.deadlineAt
}

// 선택 마감 후 결과 공개와 첫 발화자 지정
function beginTalk(state: GroupState, timing: Timing): GroupState {
  const alternating = state.question % 2 === 0
  return {
    ...state, phase: 'talk', time: state.deadlineAt, deadlineAt: state.deadlineAt + timing.talk,
    choices: [state.ownChoice ?? 'skip', alternating ? 'B' : 'A', alternating ? 'A' : 'B', 'skip'],
    firstSpeaker: (state.question + 1) % 4,
  }
}

// 대화 마감 시점의 로컬 투표 집계
function finishTalk(state: GroupState, timing: Timing): GroupState {
  const now = state.deadlineAt
  if (state.round === TALK_ROUNDS) return { ...state, phase: 'finished', time: now }

  // 두 번째 타임에서 같은 질문이면 가상 참가자 두 명이 계속하기를 선택
  const next = (state.continuing ? 1 : 2) + Number(state.ownVote === 'next')
  const keep = (state.continuing ? 2 : 1) + Number(state.ownVote !== 'next')
  const continuing = next <= keep
  return {
    ...state, phase: continuing ? 'talk' : 'select', round: state.round + 1,
    question: state.question + Number(!continuing), continuing,
    time: now, deadlineAt: now + (continuing ? timing.talk : timing.select),
    ownChoice: undefined, ownVote: undefined,
    firstSpeaker: undefined, choices: continuing ? state.choices : undefined,
    voteResult: { next, keep },
  }
}

// 기존 마감 시각 유지와 데모 세션 상태 전이
export function advanceGroup(timing: Timing, state: GroupState, action: GroupAction): GroupState {
  if (state.phase === 'finished' || action.now < state.time) return state
  if (action.type === 'choose') {
    return state.phase === 'select' && action.now < state.deadlineAt
      ? { ...state, ownChoice: action.choice, time: action.now } : state
  }
  if (action.type === 'vote') {
    return state.round < TALK_ROUNDS && !state.ownVote && isRoundEnding(timing, state, action.now)
      ? { ...state, ownVote: action.vote, time: action.now } : state
  }

  let next = state
  while (next.phase !== 'finished' && action.now >= next.deadlineAt) {
    if (next.phase === 'intro') {
      next = { ...next, phase: 'select', time: next.deadlineAt, deadlineAt: next.deadlineAt + timing.select }
    } else if (next.phase === 'select') {
      next = beginTalk(next, timing)
    } else {
      next = finishTalk(next, timing)
    }
  }
  return next.phase === 'finished' ? next : { ...next, time: action.now }
}
