import type { MetaverseProfile } from './pages/onboarding/onboardingState'
export type { MetaverseProfile } from './pages/onboarding/onboardingState'

export const LOCAL_DEMO = import.meta.env.DEV && Boolean(import.meta.hot)

export type MetaverseSession = {
  status: 'authenticated'
  user: { id: string; nickname: string }
  onboardingComplete: boolean
  profile?: MetaverseProfile
  getAccessToken(): string | undefined
}

// 서버 검증을 마친 세션의 페이지 전달 계약
export type AppSession =
  | { status: 'unavailable' | 'checking' | 'signedOut' }
  | MetaverseSession
