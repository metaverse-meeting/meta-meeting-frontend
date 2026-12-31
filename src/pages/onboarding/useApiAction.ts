import { useCallback, useRef, useState } from 'react'
import { onboardingApi } from './onboardingApi'
import type { OnboardingApi } from './onboardingState'

// 중복 제출 방지와 요청 오류 표시
export function useApiAction() {
  const busy = useRef(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  const run = useCallback(async <T,>(call: (api: OnboardingApi) => Promise<T>) => {
    if (busy.current) return undefined
    if (!onboardingApi) {
      setError('입장 서버를 준비하고 있어요. 잠시 후 다시 시도해 주세요.')
      return undefined
    }
    busy.current = true
    setPending(true)
    setError(undefined)
    try {
      return await call(onboardingApi)
    } catch {
      setError('연결에 문제가 있어요. 잠시 후 다시 시도해 주세요.')
      return undefined
    } finally {
      busy.current = false
      setPending(false)
    }
  }, [])

  return { pending, error, setError, run }
}
