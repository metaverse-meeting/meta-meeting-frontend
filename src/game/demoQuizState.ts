import type { QuizConfig } from './quizData.ts'

type Clock = { now: number; deadline: number }
type Round = { index: number; score: number }
type Question = Clock & Round & {
  phase: 'question'
  selected: number | null
  answer: number | null
  demoAnswerAt: number
}
type Result = Clock & Round & {
  phase: 'questionResult'
  answer: number | null
  demoAnswered: boolean
  correct: boolean
}
type Final = {
  phase: 'final'
  score: number
  passed: boolean
  ticket: { status: 'pending'; at: number } | { status: 'issued'; count: number } | { status: 'none' }
}

export type QuizState =
  | { phase: 'intro' | 'closed' }
  | (Clock & { phase: 'queue'; demoJoinAt: number })
  | (Clock & { phase: 'starting' })
  | Question
  | Result
  | Final

export type QuizAction =
  | { type: 'join' | 'tick' | 'exit'; now: number }
  | { type: 'select'; now: number; index: number; choice: number }
  | { type: 'submit'; now: number; index: number }

function startQuestion(config: QuizConfig, now: number, index: number, score: number): Question {
  return {
    phase: 'question', now, deadline: now + config.questionMs, index, score,
    selected: null, answer: null, demoAnswerAt: now + (config.demoParticipants.length > 0 ? config.demoAnswerMs : 0),
  }
}

// 시연용 로컬 채점. 실제 게임의 점수와 결과는 서버 기준.
function finishQuestion(config: QuizConfig, state: Question, now: number): Result {
  const correct = state.answer === config.questions[state.index].correct
  return {
    phase: 'questionResult', now, deadline: now + config.resultMs,
    index: state.index, score: state.score + Number(correct), answer: state.answer,
    demoAnswered: state.demoAnswerAt <= Math.min(now, state.deadline), correct,
  }
}

// 시연 단계 및 절대 시각 기반 입력 처리
export function advanceDemo(config: QuizConfig, state: QuizState, action: QuizAction): QuizState {
  const { now } = action
  switch (state.phase) {
    case 'intro':
      return action.type === 'join'
        ? { phase: 'queue', now, deadline: now + config.queueMs, demoJoinAt: now + config.demoJoinMs }
        : state
    case 'queue':
      if (action.type !== 'tick') return state
      return now >= state.deadline
        ? { phase: 'starting', now, deadline: now + config.startMs }
        : { ...state, now }
    case 'starting':
      if (action.type !== 'tick') return state
      return now >= state.deadline ? startQuestion(config, now, 0, 0) : { ...state, now }
    case 'question': {
      if (action.type === 'tick') {
        return now >= state.deadline || (state.answer !== null && now >= state.demoAnswerAt)
          ? finishQuestion(config, state, now)
          : { ...state, now }
      }
      if (action.type !== 'submit' && action.type !== 'select') return state
      if (action.index !== state.index || state.answer !== null) return state
      if (now >= state.deadline) return finishQuestion(config, state, now)
      if (action.type === 'select') {
        const { choice } = action
        if (!Number.isInteger(choice) || choice < 0 || choice >= config.questions[state.index].choices.length) return state
        return { ...state, selected: choice, now }
      }
      if (state.selected === null) return state
      const submitted = { ...state, answer: state.selected, now }
      return now >= state.demoAnswerAt ? finishQuestion(config, submitted, now) : submitted
    }
    case 'questionResult': {
      if (action.type !== 'tick') return state
      if (now < state.deadline) return { ...state, now }
      if (state.index + 1 < config.questions.length) return startQuestion(config, now, state.index + 1, state.score)
      const passed = state.score >= config.passScore
      return {
        phase: 'final', score: state.score, passed,
        ticket: passed && config.demoTickets > 0 ? { status: 'pending', at: now + config.ticketNoticeMs } : { status: 'none' },
      }
    }
    case 'final':
      if (action.type === 'exit') return { phase: 'closed' }
      return action.type === 'tick' && state.ticket.status === 'pending' && now >= state.ticket.at
        ? { ...state, ticket: { status: 'issued', count: config.demoTickets } }
        : state
    case 'closed':
      return state
  }
}
