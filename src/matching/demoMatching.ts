export const DEMO_CANDIDATES = [
  { id: 'cloud', nickname: '구름', avatar: '☁️', school: '인천대학교', tags: ['독서', '산책'], bio: '산책하면서 새로 발견한 공간 이야기를 나누고 싶어요.', response: 'accepted' },
  { id: 'sprout', nickname: '새싹', avatar: '🌱', school: '상명대학교', tags: ['음악', '퀴즈'], bio: '공부할 때 듣기 좋은 음악과 재미있는 퀴즈를 좋아해요.', response: 'rejected' },
] as const

export type Candidate = (typeof DEMO_CANDIDATES)[number]
type RequestStatus = 'pending' | 'accepted' | 'rejected'
type Message = { sender: 'me' | 'demo'; text: string }
export type DemoMatching = {
  tickets: number
  requests: Partial<Record<Candidate['id'], RequestStatus>>
  chats: Partial<Record<Candidate['id'], Message[]>>
}
export const EMPTY_MATCHING: DemoMatching = { tickets: 0, requests: {}, chats: {} }

export type MatchingAction =
  | { type: 'award'; count: number }
  | { type: 'request' | 'respond'; id: Candidate['id'] }
  | { type: 'send'; id: Candidate['id']; text: string }

export function availableCandidates(state: DemoMatching) {
  return state.tickets > 0 ? DEMO_CANDIDATES.filter(({ id }) => !state.requests[id]) : []
}

// 브라우저 메모리의 매칭권과 가상 응답 처리
export function updateDemoMatching(state: DemoMatching, action: MatchingAction): DemoMatching {
  if (action.type === 'award') {
    return Number.isSafeInteger(action.count) && action.count > 0
      ? { ...state, tickets: state.tickets + action.count } : state
  }
  const candidate = DEMO_CANDIDATES.find(({ id }) => id === action.id)
  if (!candidate) return state
  const { id } = candidate
  const status = state.requests[id]
  if (action.type === 'request') {
    if (status || state.tickets < 1) return state
    return { ...state, tickets: state.tickets - 1, requests: { ...state.requests, [id]: 'pending' } }
  }
  if (action.type === 'respond') {
    if (status !== 'pending') return state
    return { ...state, requests: { ...state.requests, [id]: candidate.response } }
  }
  if (action.type !== 'send' || status !== 'accepted') return state
  const text = action.text.trim()
  if (!text || text.length > 300) return state
  const messages: Message[] = [
    ...(state.chats[id] ?? []),
    { sender: 'me', text },
    { sender: 'demo', text: '반가워요! 광장에서 어떤 게임을 즐겼나요?' },
  ]
  return { ...state, chats: { ...state.chats, [id]: messages } }
}
