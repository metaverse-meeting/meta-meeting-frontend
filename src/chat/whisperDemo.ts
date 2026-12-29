import { readChatText } from '../metaverse/prototypeProtocol.ts'

export const WHISPER_RANGE = 80
export const WHISPER_REQUEST_MS = 20_000
export const WHISPER_RETRY_MS = 300_000

export type WhisperPeer = { id: string; nickname: string }
type Direction = 'incoming' | 'outgoing'
type Session =
  | { phase: 'pending'; peer: WhisperPeer; direction: Direction; deadline: number }
  | { phase: 'active'; peer: WhisperPeer; messages: { own: boolean; text: string }[] }

export type WhisperState = { session?: Session; retry: Record<string, number>; notice: string }
export const EMPTY_WHISPER: WhisperState = { retry: {}, notice: '' }

type Action =
  | { type: 'request'; peer: WhisperPeer; direction: Direction; now: number; nearby: boolean }
  | { type: 'observe'; now: number; nearby: boolean; interrupted?: 'self' | 'peer' }
  | { type: 'accept' | 'reject'; now: number; nearby: boolean }
  | { type: 'send'; text: string; nearby: boolean }
  | { type: 'end'; notice: string }

const retryKey = (peer: WhisperPeer, direction: Direction) => direction + ':' + peer.id

// 근접 요청과 로컬 대화 상태 전이
export function updateWhisper(state: WhisperState, action: Action): WhisperState {
  const { session } = state
  if (action.type === 'request') {
    if (session) return state
    if (!action.nearby) return { ...state, notice: '가까이 이동한 뒤 요청할 수 있습니다.' }
    const key = retryKey(action.peer, action.direction)
    if ((state.retry[key] ?? 0) > action.now) return { ...state, notice: '거절 후 5분이 지나면 다시 요청할 수 있습니다.' }
    const retry = Object.fromEntries(Object.entries(state.retry).filter(([, until]) => until > action.now))
    return { retry, notice: '', session: {
      phase: 'pending', peer: action.peer, direction: action.direction, deadline: action.now + WHISPER_REQUEST_MS,
    } }
  }
  if (action.type === 'end') return { ...state, session: undefined, notice: action.notice }
  if (!session) return state
  if (action.type === 'observe' && action.interrupted) return {
    ...state, session: undefined, notice: action.interrupted === 'self'
      ? '광장 연결이 끊겨 귓속말이 종료됐습니다.'
      : '상대가 광장을 떠나거나 연결이 끊겨 귓속말이 종료됐습니다.',
  }
  if (!action.nearby) return { ...state, session: undefined, notice: '상대가 멀어져 귓속말이 종료됐습니다.' }
  if (session.phase === 'pending' && 'now' in action && action.now >= session.deadline) {
    return { ...state, session: undefined, notice: '귓속말 요청이 만료됐습니다.' }
  }
  if (session.phase === 'pending' && action.type === 'accept') {
    return { ...state, session: { phase: 'active', peer: session.peer, messages: [] }, notice: '' }
  }
  if (session.phase === 'pending' && action.type === 'reject') {
    return { session: undefined, retry: { ...state.retry, [retryKey(session.peer, session.direction)]: action.now + WHISPER_RETRY_MS },
      notice: '요청이 거절됐습니다. 같은 상대에게 5분 뒤 다시 요청할 수 있습니다.' }
  }
  if (session.phase === 'active' && action.type === 'send') {
    const text = readChatText({ text: action.text })
    if (!text) return state
    return { ...state, session: { ...session, messages: [
      ...session.messages.slice(-48), { own: true, text }, { own: false, text: '안녕하세요! 이 메시지는 로컬 자동 응답입니다.' },
    ] } }
  }
  return state
}
