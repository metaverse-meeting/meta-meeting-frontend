import type { MetaverseProfile } from '../pages/onboarding/onboardingState.ts'
import type { SpaceKey } from '../metaverse/spaces.ts'

export type Campus = Exclude<SpaceKey, 'plaza'>
export type SeatType = 'women' | 'men'
type Availability = 'open' | 'running' | 'full' | 'closed'
type Guest = { nickname: string; avatar: string }
type Seat = { type: SeatType; own: boolean; guest?: Guest }
type Session = { campus: Campus; seat: SeatType; joinedAt: number; requestedAt: number; startsAt: number }
export type LobbyState = { remaining: number; session?: Session; now: number; notice: string }

export const INITIAL_LOBBY: LobbyState = { remaining: 3, now: 0, notice: '' }
const ARRIVAL_MS = 1200
const COUNTDOWN_MS = 3000
const AVAILABILITY: Record<Campus, Availability> = {
  kangnam: 'closed', khu: 'open', dongduk: 'open', inu: 'open', smu: 'running', hufs: 'full', erica: 'open',
}
export const AVAILABILITY_LABEL = { open: '모집 중', running: '진행 중', full: '자리 마감', closed: '이벤트 마감' }
const SEAT_TYPES = ['women', 'men', 'women', 'men'] as const
const GUESTS: readonly Guest[] = [
  { nickname: '초록', avatar: '🌿' }, { nickname: '달빛', avatar: '🌙' },
  { nickname: '하늘', avatar: '☁️' }, { nickname: '별', avatar: '⭐' },
]

type LobbyAction =
  | { type: 'join'; campus: Campus; seat: SeatType; now: number }
  | { type: 'tick'; now: number }
  | { type: 'leave' | 'cancelWaiting' | 'cancelDemo'; now: number }
  | { type: 'guestLeftDemo'; now: number }
  | { type: 'clearNotice' }

// 참가 가능 여부와 좌석 스냅샷
export function readLobby(state: LobbyState, campus: Campus) {
  const status = AVAILABILITY[campus]
  const session = state.session?.campus === campus ? state.session : undefined
  const phase = !session ? 'idle' : state.now >= session.startsAt ? 'started'
    : state.now >= session.startsAt - COUNTDOWN_MS ? 'countdown' : 'waiting'
  const count = session ? Math.min(4, 1 + Math.floor((state.now - session.joinedAt) / ARRIVAL_MS))
    : status === 'full' || status === 'running' ? 4 : 0
  const ownIndex = session ? SEAT_TYPES.indexOf(session.seat) : -1
  let guestsLeft = count - Number(ownIndex >= 0)
  const seats: Seat[] = SEAT_TYPES.map((type, index) => ({
    type,
    own: index === ownIndex,
    guest: index === ownIndex ? { nickname: '나 (데모)', avatar: '🙂' } : guestsLeft-- > 0 ? GUESTS[index] : undefined,
  }))
  return {
    status,
    phase,
    seats,
    count,
    waitingSeconds: session ? Math.max(0, Math.floor((state.now - session.requestedAt) / 1000)) : 0,
    seconds: session ? Math.max(0, Math.ceil((session.startsAt - state.now) / 1000)) : 0,
    canJoin: status === 'open' && state.remaining > 0 && !state.session,
  } as const
}

// 이벤트 시각까지의 그룹 시작 및 단일 차감
function settleLobby(state: LobbyState, now: number): LobbyState {
  if (!state.session || state.now >= state.session.startsAt || now <= state.now) return state
  return { ...state, now, remaining: state.remaining - Number(now >= state.session.startsAt) }
}

// 그룹 대기와 종료의 상태 전이
export function updateLobby(state: LobbyState, action: LobbyAction): LobbyState {
  switch (action.type) {
    case 'join':
      if (!readLobby(state, action.campus).canJoin) return state
      return { ...state, now: action.now, notice: '', session: {
        campus: action.campus, seat: action.seat, joinedAt: action.now, requestedAt: action.now, startsAt: action.now + 3 * ARRIVAL_MS + COUNTDOWN_MS,
      } }
    case 'tick':
      return settleLobby(state, action.now)
    case 'leave':
    case 'cancelWaiting':
    case 'cancelDemo': {
      if (!state.session || action.now < state.now) return state
      const settled = settleLobby(state, action.now)
      const started = settled.now >= state.session.startsAt
      if (started && action.type !== 'leave') return settled
      return { ...settled, session: undefined, notice: started ? '' : action.type === 'cancelDemo'
        ? '시연 중 그룹이 취소됐습니다. 데모 참여 횟수는 차감되지 않았습니다.'
        : '대기를 취소했습니다. 데모 참여 횟수는 차감되지 않았습니다.' }
    }
    case 'guestLeftDemo': {
      const session = state.session
      if (!session || action.now < state.now) return state
      const settled = settleLobby(state, action.now)
      if (readLobby(settled, session.campus).phase !== 'countdown') return settled
      return {
        ...settled, notice: '가상 참가자가 나가 다시 대기합니다.',
        session: { ...session, joinedAt: action.now - 2 * ARRIVAL_MS, startsAt: action.now + ARRIVAL_MS + COUNTDOWN_MS },
      }
    }
    case 'clearNotice':
      return state.notice ? { ...state, notice: '' } : state
  }
}

// 온보딩 사용자 좌석과 로컬 대화 참가 조건
export function getGroupParticipation(profile?: Pick<MetaverseProfile, 'gender' | 'microphone'>) {
  return { seat: profile?.gender, allowed: !profile || profile.microphone === 'passed' }
}
