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
  phase: 'intro' | 'select' | 'talk' | 'vote' | 'finished'
  time: number
  deadlineAt: number
  round: number
  question: number
  choices?: readonly [Choice, Choice, Choice, Choice]
  firstSpeaker?: number
  continuing: boolean
  voteResult?: { next: number; keep: number }
}

export type GroupAction =
  | { type: 'tick'; now: number }
  | { type: 'choose'; choice: Choice; now: number }
  | { type: 'vote'; vote: Vote; now: number }

export function startGroupSession(now: number, timing: Timing): GroupState {
  return { phase: 'intro', time: now, deadlineAt: now + timing.intro, round: 1, question: 0, continuing: false }
}

function beginTalk(state: GroupState, now: number, timing: Timing, choice: Choice): GroupState {
  const alternating = state.question % 2 === 0
  return {
    ...state, phase: 'talk', time: now, deadlineAt: now + timing.talk, continuing: false,
    choices: [choice, alternating ? 'B' : 'A', alternating ? 'A' : 'B', 'skip'],
    firstSpeaker: (state.question + 1) % 4,
  }
}

function applyVote(state: GroupState, now: number, timing: Timing, vote: Vote): GroupState {
  const next = 2 + Number(vote === 'next')
  const continuing = next <= 2
  return {
    ...state, phase: continuing ? 'talk' : 'select', round: state.round + 1,
    question: state.question + Number(!continuing), continuing,
    time: now, deadlineAt: now + (continuing ? timing.talk : timing.select),
    firstSpeaker: undefined, choices: continuing ? state.choices : undefined,
    voteResult: { next, keep: 4 - next },
  }
}

// 마감 시각에 따른 데모 세션 상태 전이
export function advanceGroup(timing: Timing, state: GroupState, action: GroupAction): GroupState {
  if (state.phase === 'finished' || action.now < state.time) return state
  if (action.now < state.deadlineAt) {
    if (state.phase === 'select' && action.type === 'choose') return beginTalk(state, action.now, timing, action.choice)
    if (state.phase === 'vote' && action.type === 'vote') return applyVote(state, action.now, timing, action.vote)
    return action.type === 'tick' ? { ...state, time: action.now } : state
  }
  const now = action.now
  switch (state.phase) {
    case 'intro':
      return { ...state, phase: 'select', time: now, deadlineAt: now + timing.select }
    case 'select':
      return beginTalk(state, now, timing, 'skip')
    case 'talk':
      return state.round === TALK_ROUNDS
        ? { ...state, phase: 'finished', time: now, deadlineAt: now }
        : { ...state, phase: 'vote', time: now, deadlineAt: now + timing.vote }
    case 'vote':
      return applyVote(state, now, timing, 'continue')
  }
}
