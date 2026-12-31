import { useEffect, useRef, useState } from 'react'
import { createVoiceConnection, initialVoiceState, type VoiceRoomCredentials } from './createVoiceConnection'
import { mountVoiceRoom, type VoiceRoomSlot } from './voiceRoomLifecycle'

// 승인된 세션의 음성방 생명주기 관리
export function useVoiceRoom(credentials: VoiceRoomCredentials | null) {
  const url = credentials?.url
  const participantToken = credentials?.participantToken
  const [state, setState] = useState(initialVoiceState)
  const [attempt, setAttempt] = useState(0)
  const slot = useRef<VoiceRoomSlot>({ current: null, closing: Promise.resolve() })

  useEffect(() => mountVoiceRoom(
    window,
    slot.current,
    url && participantToken
      ? (onState) => createVoiceConnection({ url, participantToken }, onState)
      : null,
    setState,
  ), [url, participantToken, attempt])

  return {
    ...state,
    setMuted: (muted: boolean) => slot.current.current?.setMuted(muted),
    startAudio: () => slot.current.current?.startAudio(),
    retry: () => setAttempt((value) => value + 1),
  }
}
