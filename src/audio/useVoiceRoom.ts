import { useEffect, useRef, useState } from 'react'
import { createVoiceConnection, initialVoiceState, type VoiceRoomCredentials } from './createVoiceConnection'

// 승인된 세션의 음성방 생명주기 관리
export function useVoiceRoom(credentials: VoiceRoomCredentials | null) {
  const url = credentials?.url
  const participantToken = credentials?.participantToken
  const [state, setState] = useState(initialVoiceState)
  const [attempt, setAttempt] = useState(0)
  const connection = useRef<ReturnType<typeof createVoiceConnection> | null>(null)

  useEffect(() => {
    let cancelled = false

    // StrictMode 첫 정리 이후 실제 연결 시작
    queueMicrotask(() => {
      if (cancelled) return
      if (!url || !participantToken) {
        setState(initialVoiceState)
        return
      }
      const current = createVoiceConnection({ url, participantToken }, (next) => {
        if (!cancelled) setState(next)
      })
      connection.current = current
      void current.connect()
    })

    function stop() {
      cancelled = true
      connection.current?.disconnect()
      connection.current = null
    }

    function onPageHide() {
      stop()
      setState(initialVoiceState)
    }

    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      stop()
    }
  }, [url, participantToken, attempt])

  return {
    ...state,
    setMuted: (muted: boolean) => connection.current?.setMuted(muted),
    startAudio: () => connection.current?.startAudio(),
    retry: () => setAttempt((value) => value + 1),
  }
}
