export type QuizQuestion = {
  prompt: string
  choices: readonly string[]
  correct: number
  demoAnswer: number
}

export type QuizConfig = {
  questions: readonly QuizQuestion[]
  demoParticipants: readonly string[]
  passScore: number
  demoTickets: number
  queueMs: number
  demoJoinMs: number
  startMs: number
  questionMs: number
  demoAnswerMs: number
  resultMs: number
  ticketNoticeMs: number
}

export const DEMO_QUIZ: QuizConfig = {
  questions: [
    { prompt: '낮과 밤이 생기는 주된 이유는 무엇인가요?', choices: ['지구의 자전', '지구의 공전', '달의 공전', '태양의 크기 변화'], correct: 0, demoAnswer: 0 },
    { prompt: '물의 화학식은 무엇인가요?', choices: ['CO₂', 'O₂', 'H₂O', 'NaCl'], correct: 2, demoAnswer: 2 },
    { prompt: '다음 중 가장 큰 바다는 무엇인가요?', choices: ['대서양', '태평양', '인도양', '북극해'], correct: 1, demoAnswer: 1 },
    { prompt: '피아노의 일반적인 건반 수는 몇 개인가요?', choices: ['61개', '76개', '92개', '88개'], correct: 3, demoAnswer: 2 },
    { prompt: '정육면체의 면은 모두 몇 개인가요?', choices: ['4개', '6개', '8개', '12개'], correct: 1, demoAnswer: 1 },
  ],
  demoParticipants: ['가상 참가자'],
  passScore: 3,
  demoTickets: 1,
  queueMs: 2400,
  demoJoinMs: 900,
  startMs: 2400,
  questionMs: 20_000,
  demoAnswerMs: 3500,
  resultMs: 3800,
  ticketNoticeMs: 850,
}
