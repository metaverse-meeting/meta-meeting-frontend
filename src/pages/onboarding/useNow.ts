import { useEffect, useState } from 'react'

// 남은 시간 표시용 현재 시각
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (!active) return
    const interval = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(interval)
  }, [active])
  return now
}
