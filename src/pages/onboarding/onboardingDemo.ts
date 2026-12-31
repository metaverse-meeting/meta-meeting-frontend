import { WRONG_CODE_LIMIT, type OnboardingApi } from './onboardingState.ts'

export const DEMO_INVITES = { open: '111111', early: '222222', closed: '333333' }
export const DEMO_EMAIL_CODE = '123456'
export const DEMO_TAKEN_NICKNAME = '하루'
const OPENS_IN_MS = 10_000
const EXPIRES_IN_MS = 300_000
const RESEND_IN_MS = 30_000

// 메일 발송과 저장이 없는 탭 내 입장 시연
export function createOnboardingDemo(clock: () => number = () => performance.now(), delayMs = 300): OnboardingApi {
  let opensAt: number | undefined
  let mail: { expiresAt: number; attempts: number } | undefined
  const reply = <T>(result: T) => new Promise<T>((resolve) => setTimeout(resolve, delayMs, result))

  return {
    checkInvite(code) {
      if (code === DEMO_INVITES.open) return reply({ status: 'open' })
      if (code === DEMO_INVITES.closed) return reply({ status: 'closed' })
      if (code !== DEMO_INVITES.early) return reply({ status: 'invalid' })
      opensAt ??= clock() + OPENS_IN_MS
      const opensInMs = opensAt - clock()
      return reply(opensInMs > 0 ? { status: 'early', opensInMs } : { status: 'open' })
    },
    sendCode(_school, email) {
      if (!/\.ac\.kr$/i.test(email)) return reply({ status: 'notSchool' })
      mail = { expiresAt: clock() + EXPIRES_IN_MS, attempts: 0 }
      return reply({ status: 'sent', expiresInMs: EXPIRES_IN_MS, resendInMs: RESEND_IN_MS })
    },
    verifyCode(code) {
      if (!mail || clock() >= mail.expiresAt) return reply({ status: 'expired' })
      if (mail.attempts >= WRONG_CODE_LIMIT) return reply({ status: 'locked' })
      if (code === DEMO_EMAIL_CODE) return reply({ status: 'verified' })
      mail.attempts += 1
      return reply(mail.attempts >= WRONG_CODE_LIMIT ? { status: 'locked' } : { status: 'wrong', attempts: mail.attempts })
    },
    saveProfile({ nickname }) {
      return reply({ status: nickname === DEMO_TAKEN_NICKNAME ? 'nicknameTaken' : 'saved' })
    },
  }
}
