const EVENTS = [
  'connection_failed', 'connection_restored', 'whisper_ended', 'group_wait_cancelled',
  'group_cancelled_demo', 'session_exited', 'mic_muted_demo', 'mic_unmuted_demo',
  'report_opened', 'inquiry_opened', 'ballot_submitted_demo', 'consent_submitted_demo',
] as const

type SafetyEvent = (typeof EVENTS)[number]
type Entry = { event: SafetyEvent; at: number }
const LIMIT = 100

// 본문과 사용자 식별자를 받지 않는 탭 내 데모 기록
export function createSafetyLog(clock: () => number = Date.now) {
  const entries: Entry[] = []
  return {
    record(event: SafetyEvent) {
      if (!EVENTS.includes(event)) return
      if (entries.length >= LIMIT) entries.shift()
      entries.push({ event, at: clock() })
    },
    snapshot() {
      return entries.map((entry) => ({ ...entry }))
    },
  }
}

export const safetyLog = createSafetyLog()
