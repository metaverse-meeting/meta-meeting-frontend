import { initialVoiceState, type createVoiceConnection, type VoiceState } from './createVoiceConnection.ts'

type Connection = ReturnType<typeof createVoiceConnection>
export type VoiceRoomSlot = {
  current: Connection | null
  closing: Promise<void>
}

// 화면 복원과 음성방 교체 생명주기 관리
export function mountVoiceRoom(
  page: EventTarget,
  slot: VoiceRoomSlot,
  create: ((onState: (state: VoiceState) => void) => Connection) | null,
  onState: (state: VoiceState) => void,
) {
  let cancelled = false
  let hidden = false
  let current: Connection | null = null
  const update = (state: VoiceState) => {
    if (!cancelled) onState(state)
  }

  // StrictMode 첫 정리와 이전 방 종료 이후 연결 시작
  void Promise.resolve().then(async () => {
    if (cancelled) return
    if (!create) {
      update(initialVoiceState)
      return
    }
    update({ ...initialVoiceState, status: 'connecting' })
    await slot.closing
    if (cancelled) return
    current = create(update)
    slot.current = current
    return current.connect()
  }).catch(() => update({ ...initialVoiceState, status: 'failed' }))

  function stop() {
    cancelled = true
    if (!current) return
    if (slot.current === current) slot.current = null
    slot.closing = current.disconnect()
    // 다음 연결은 종료 실패를 확인하고 시작을 차단할 수 있음
    void slot.closing.catch(() => {})
    current = null
  }

  function onPageHide() {
    hidden = true
    stop()
  }

  function onPageShow(event: Event) {
    if (!hidden || !(event as PageTransitionEvent).persisted) return
    hidden = false
    // 복원된 화면에서는 권한 확인 뒤 명시적으로 재접속
    onState(create ? { ...initialVoiceState, status: 'disconnected' } : initialVoiceState)
  }

  page.addEventListener('pagehide', onPageHide)
  page.addEventListener('pageshow', onPageShow)
  return () => {
    page.removeEventListener('pagehide', onPageHide)
    page.removeEventListener('pageshow', onPageShow)
    stop()
  }
}
