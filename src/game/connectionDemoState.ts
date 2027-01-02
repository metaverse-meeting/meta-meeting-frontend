type Scenario = 'mutual' | 'unmatched' | 'decline' | 'silent'
type Deadline = { now: number; deadlineAt: number }
type Decision = Deadline & { peer: number }
type Terminal = { phase: 'unmatched' | 'private'; reason: 'none' | 'timeout' | 'declined' | 'reported' }
export type ConnectionState =
  | ({ phase: 'ballot' } & Deadline)
  | ({ phase: 'ballotSent'; target: number | null } & Deadline)
  | { phase: 'matched'; peer: number }
  | ({ phase: 'pair' | 'decide' } & Decision)
  | ({ phase: 'consentSent'; submittedAt: number } & Decision)
  | { phase: 'released'; contact: string }
  | Terminal

export const CONNECTION_TIMINGS = {
  standard: { ballot: 30_000, result: 1200, move: 2500, pair: 300_000, notice: 30_000, consent: 60_000 },
  quick: { ballot: 12_000, result: 700, move: 1500, pair: 12_000, notice: 6_000, consent: 12_000 },
}

export type ConnectionConfig = {
  timing: typeof CONNECTION_TIMINGS.standard
  candidates: readonly number[]
  scenario: Scenario
}

export type ConnectionAction =
  | { type: 'tick'; now: number; interrupted?: boolean }
  | { type: 'submitBallot'; target: number | null; now: number }
  | { type: 'enterPair'; now: number }
  | { type: 'keepPrivate'; now: number }
  | { type: 'report'; now: number }
  | { type: 'allowShare'; handle: string; confirmed: boolean; now: number }

export function startConnection(now: number, config: ConnectionConfig): ConnectionState {
  return { phase: 'ballot', now, deadlineAt: now + config.timing.ballot }
}

export function normalizeHandle(input: string) {
  const handle = input.trim().replace(/^@/, '')
  return /^[a-zA-Z0-9._]{1,30}$/.test(handle) ? handle : null
}

function decide(peer: number, now: number, consentMs: number): ConnectionState {
  return { phase: 'decide', peer, now, deadlineAt: now + consentMs }
}

// 본인 제출과 공개된 결과만 포함하는 로컬 모의 상태
export function advanceConnection(config: ConnectionConfig, state: ConnectionState, action: ConnectionAction): ConnectionState {
  const now = action.now
  if ('now' in state && now < state.now) return state

  switch (state.phase) {
    case 'ballot':
      if (now >= state.deadlineAt) return { phase: 'unmatched', reason: 'timeout' }
      if (action.type === 'submitBallot' && (action.target === null || config.candidates.includes(action.target))) {
        return { phase: 'ballotSent', target: action.target, now, deadlineAt: now + config.timing.result }
      }
      break
    case 'ballotSent':
      if (action.type === 'tick' && now >= state.deadlineAt) {
        return state.target !== null && config.scenario !== 'unmatched'
          ? { phase: 'matched', peer: state.target }
          : { phase: 'unmatched', reason: 'none' }
      }
      break
    case 'matched':
      if (action.type === 'enterPair') return { phase: 'pair', peer: state.peer, now, deadlineAt: now + config.timing.pair }
      break
    case 'pair':
      if (action.type === 'report') return { phase: 'private', reason: 'reported' }
      if (now >= state.deadlineAt) return decide(state.peer, now, config.timing.consent)
      break
    case 'decide':
      if (action.type === 'report') return { phase: 'private', reason: 'reported' }
      if (now >= state.deadlineAt) return { phase: 'private', reason: 'timeout' }
      if (action.type === 'keepPrivate') return { phase: 'private', reason: 'declined' }
      if (action.type === 'allowShare' && action.confirmed && normalizeHandle(action.handle)) {
        return { phase: 'consentSent', peer: state.peer, deadlineAt: state.deadlineAt, submittedAt: now, now }
      }
      break
    case 'consentSent':
      if (now >= state.deadlineAt) return { phase: 'private', reason: 'timeout' }
      if (action.type === 'tick' && !action.interrupted && now - state.submittedAt >= config.timing.result) {
        if (config.scenario === 'decline') return { phase: 'private', reason: 'declined' }
        if (config.scenario === 'mutual') return { phase: 'released', contact: 'sseomple_demo_' + (state.peer + 1) }
      }
      break
  }

  return action.type === 'tick' && 'now' in state ? { ...state, now } : state
}
