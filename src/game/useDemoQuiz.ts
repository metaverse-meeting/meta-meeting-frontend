import { useEffect, useReducer } from 'react'
import { DEMO_QUIZ, type QuizConfig } from './quizData'
import { advanceDemo, type QuizAction, type QuizState } from './demoQuizState'

type Intent<T = QuizAction> = T extends QuizAction ? Omit<T, 'now'> : never
const TICK_MS = 100

// 데모 시계 연결 및 모달 종료 시 타이머 정리
export function useDemoQuiz(config: QuizConfig = DEMO_QUIZ) {
  const [state, dispatch] = useReducer(
    (previous: QuizState, action: QuizAction) => advanceDemo(config, previous, action),
    { phase: 'intro' },
  )
  const ticking = state.phase !== 'intro' && state.phase !== 'closed' &&
    (state.phase !== 'final' || state.ticket.status === 'pending')

  useEffect(() => {
    if (!ticking) return
    const timer = window.setInterval(() => dispatch({ type: 'tick', now: performance.now() }), TICK_MS)
    return () => window.clearInterval(timer)
  }, [ticking])

  function send(intent: Intent) {
    dispatch({ ...intent, now: performance.now() })
  }

  return { state, send }
}
