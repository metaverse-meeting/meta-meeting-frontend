import { LOCAL_DEMO } from '../../session'
import { createOnboardingDemo } from './onboardingDemo'
import type { OnboardingApi } from './onboardingState'

// 운영 빌드에서 제외되는 로컬 시연 응답
export const onboardingApi: OnboardingApi | undefined = LOCAL_DEMO ? createOnboardingDemo() : undefined
