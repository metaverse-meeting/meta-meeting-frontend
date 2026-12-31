import {
  ConnectionState, Room, RoomEvent, Track, createLocalAudioTrack,
  type LocalAudioTrack, type RemoteTrack,
} from 'livekit-client'

export interface VoiceRoomCredentials {
  url: string
  participantToken: string
}

type Status = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'failed'
type MicrophoneError = 'permission-denied' | 'unavailable'
export interface VoiceState {
  status: Status
  muted: boolean
  micPending: boolean
  microphoneError: MicrophoneError | null
  needsPlaybackGesture: boolean
  speakingIdentities: readonly string[]
}

export const initialVoiceState: VoiceState = {
  status: 'idle', muted: true, micPending: false, microphoneError: null,
  needsPlaybackGesture: false, speakingIdentities: [],
}

type VoiceDependencies = {
  createRoom: () => Room
  captureMicrophone: () => Promise<LocalAudioTrack>
}
const defaults: VoiceDependencies = {
  createRoom: () => new Room(),
  captureMicrophone: () => createLocalAudioTrack(),
}

// 음성방 연결과 오디오 리소스 관리
export function createVoiceConnection(
  credentials: VoiceRoomCredentials,
  onState: (state: VoiceState) => void,
  dependencies = defaults,
) {
  const room = dependencies.createRoom()
  const playback = new Map<RemoteTrack, HTMLMediaElement>()
  let microphone: LocalAudioTrack | undefined
  let publishing: ReturnType<Room['localParticipant']['publishTrack']> | undefined
  let closing: Promise<void> | undefined
  let started = false
  let closed = false
  let state = initialVoiceState

  function update(patch: Partial<VoiceState>) {
    state = { ...state, ...patch }
    onState(state)
  }

  function attach(track: RemoteTrack) {
    if (closed || track.kind !== Track.Kind.Audio || playback.has(track)) return
    const element = track.attach()
    playback.set(track, element)
    element.hidden = true
    document.body.append(element)
  }

  function detach(track: RemoteTrack) {
    const element = playback.get(track)
    if (!element) return
    playback.delete(track)
    track.detach(element)
    element.remove()
  }

  function syncPlayback() {
    update({ needsPlaybackGesture: !room.canPlaybackAudio })
  }

  function syncConnection(status: ConnectionState) {
    if (status === ConnectionState.Connected) update({ status: 'connected' })
    if (status === ConnectionState.Reconnecting || status === ConnectionState.SignalReconnecting) {
      update({ status: 'reconnecting', speakingIdentities: [] })
    }
  }

  // 연결 종료와 트랙·리스너 정리
  function close(status: 'idle' | 'failed' | 'disconnected' = 'idle') {
    if (closing) return closing
    closed = true
    room.removeAllListeners()
    for (const track of playback.keys()) detach(track)
    const track = microphone
    track?.stop()
    microphone = undefined
    const pending = publishing
    closing = room.dispose().then(async () => {
      const publication = await pending?.catch(() => undefined)
      if (track && publication && room.localParticipant.getTrackPublication(Track.Source.Microphone) === publication) {
        await room.localParticipant.unpublishTrack(track, false)
      }
    })
    void closing.catch(() => {})
    update({ ...initialVoiceState, status })
    return closing
  }

  room.on(RoomEvent.TrackSubscribed, attach)
  room.on(RoomEvent.TrackUnsubscribed, detach)
  room.on(RoomEvent.AudioPlaybackStatusChanged, syncPlayback)
  room.on(RoomEvent.ConnectionStateChanged, syncConnection)
  room.on(RoomEvent.Disconnected, () => close(state.status === 'connecting' ? 'failed' : 'disconnected'))
  room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
    if (state.status === 'connected') update({ speakingIdentities: speakers.map(({ identity }) => identity) })
  })

  async function connect() {
    if (started || closed) return
    started = true
    update({ status: 'connecting' })
    try {
      await room.connect(credentials.url, credentials.participantToken)
      if (closed) return
      syncConnection(room.state)
      syncPlayback()
    } catch {
      close('failed')
    }
  }

  // 마이크 권한 요청과 음소거 상태 갱신
  async function setMuted(muted: boolean) {
    if (closed || state.status !== 'connected' || state.micPending || state.muted === muted) return
    update({ micPending: true, microphoneError: null })
    let captured: LocalAudioTrack | undefined
    try {
      if (microphone) {
        await (muted ? microphone.mute() : microphone.unmute())
      } else {
        captured = await dependencies.captureMicrophone()
        // 권한 요청 중 방을 나간 경우 뒤늦게 도착한 트랙 정리
        if (closed || state.status !== 'connected') {
          captured.stop()
          return
        }
        microphone = captured
        publishing = room.localParticipant.publishTrack(captured, { source: Track.Source.Microphone })
        await publishing
      }
      if (!closed) update({ muted })
    } catch (error) {
      if (captured && microphone === captured) {
        captured.stop()
        microphone = undefined
      }
      if (!closed) {
        const denied = error instanceof Error && ['NotAllowedError', 'PermissionDeniedError'].includes(error.name)
        update({ microphoneError: denied ? 'permission-denied' : 'unavailable' })
      }
    } finally {
      publishing = undefined
      if (!closed) update({ micPending: false })
    }
  }

  async function startAudio() {
    if (closed || state.status !== 'connected') return
    try {
      await room.startAudio()
      if (!closed) syncPlayback()
    } catch {
      if (!closed) update({ needsPlaybackGesture: true })
    }
  }

  return { connect, disconnect: () => close(), setMuted, startAudio }
}
