/// <reference lib="dom" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import { ConnectionState, RoomEvent, Track, type LocalAudioTrack, type Room } from 'livekit-client'
import { createVoiceConnection, initialVoiceState, type VoiceState } from '../src/audio/createVoiceConnection.ts'

import { mountVoiceRoom, type VoiceRoomSlot } from '../src/audio/voiceRoomLifecycle.ts'

function fixture() {
  const events = new EventEmitter()
  const mic = {
    stops: 0, muted: false,
    stop() { this.stops++ },
    async mute() { this.muted = true },
    async unmute() { this.muted = false },
  }
  const fake = Object.assign(events, {
    state: ConnectionState.Disconnected,
    canPlaybackAudio: true,
    connects: 0,
    disconnects: 0,
    localParticipant: {
      async publishTrack(): Promise<object | undefined> { return undefined },
      getTrackPublication(): object | undefined { return undefined },
      async unpublishTrack(track: LocalAudioTrack) { void track },
    },
    async connect() {
      this.connects++
      this.state = ConnectionState.Connected
      events.emit(RoomEvent.ConnectionStateChanged, this.state)
    },
    async dispose() { this.disconnects++ },
    async startAudio() { this.canPlaybackAudio = true },
  })
  let capture = async () => mic as unknown as LocalAudioTrack
  let state = initialVoiceState
  const voice = createVoiceConnection({ url: 'wss://example.invalid', participantToken: 'fixture' },
    (next) => { state = next },
    { createRoom: () => fake as unknown as Room, captureMicrophone: () => capture() },
  )
  return {
    voice, fake, mic, state: () => state,
    setCapture: (replacement: typeof capture) => { capture = replacement },
  }
}

test('voice starts muted and retries permission after denial, then mutes and releases the microphone', async () => {
  const { voice, mic, fake, state, setCapture } = fixture()
  await voice.connect()
  assert.equal(state().muted, true)
  setCapture(async () => { throw new DOMException('denied', 'NotAllowedError') })
  await voice.setMuted(false)
  assert.equal(state().microphoneError, 'permission-denied')
  assert.equal(state().muted, true)
  setCapture(async () => mic as unknown as LocalAudioTrack)
  await voice.setMuted(false)
  assert.equal(state().muted, false)
  assert.equal(state().microphoneError, null)
  await voice.setMuted(true)
  assert.equal(mic.muted, true)
  assert.equal(state().muted, true)
  voice.disconnect()
  assert.equal(mic.stops, 1)
  assert.equal(fake.disconnects, 1)
  assert.deepEqual(fake.eventNames(), [])
})

test('leaving while a microphone prompt is open stops the late capture without publishing', async () => {
  const { voice, mic, fake, state, setCapture } = fixture()
  await voice.connect()
  let resolve!: (track: LocalAudioTrack) => void
  setCapture(() => new Promise((complete) => { resolve = complete }))
  let publications = 0
  fake.localParticipant.publishTrack = async () => { publications++ }
  const pending = voice.setMuted(false)
  voice.disconnect()
  resolve(mic as unknown as LocalAudioTrack)
  await pending
  assert.equal(mic.stops, 1)
  assert.equal(publications, 0)
  assert.deepEqual(state(), initialVoiceState)
})

test('connection failure cleans up listeners and a new connection can start after failure', async () => {
  const failed = fixture()
  failed.fake.connect = async () => { throw new Error('unreachable') }
  await failed.voice.connect()
  assert.equal(failed.state().status, 'failed')
  assert.deepEqual(failed.fake.eventNames(), [])
  assert.equal(failed.fake.disconnects, 1)

  const next = fixture()
  await Promise.all([next.voice.connect(), next.voice.connect()])
  assert.equal(next.fake.connects, 1)
  assert.equal(next.fake.listenerCount(RoomEvent.TrackSubscribed), 1)
  next.fake.emit(RoomEvent.ActiveSpeakersChanged, [{ identity: 'speaker' }])
  assert.deepEqual(next.state().speakingIdentities, ['speaker'])
  next.fake.emit(RoomEvent.ConnectionStateChanged, ConnectionState.Reconnecting)
  assert.equal(next.state().status, 'reconnecting')
  assert.deepEqual(next.state().speakingIdentities, [])
  next.fake.emit(RoomEvent.ConnectionStateChanged, ConnectionState.Connected)
  assert.equal(next.state().status, 'connected')
  next.voice.disconnect()
  assert.deepEqual(next.fake.eventNames(), [])
})

test('remote audio attaches once, resumes through a gesture and detaches on unsubscribe or exit', async (t) => {
  const { voice, fake, state } = fixture()
  let appended = 0
  let removed = 0
  let detached = 0
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true, value: { body: { append() { appended++ } } },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })

  const track = { kind: Track.Kind.Audio, attach: () => ({ remove() { removed++ } }), detach() { detached++ } }
  await voice.connect()
  fake.emit(RoomEvent.TrackSubscribed, track)
  fake.emit(RoomEvent.TrackSubscribed, track)
  assert.equal(appended, 1)
  fake.canPlaybackAudio = false
  fake.emit(RoomEvent.AudioPlaybackStatusChanged, false)
  assert.equal(state().needsPlaybackGesture, true)
  await voice.startAudio()
  assert.equal(state().needsPlaybackGesture, false)
  fake.emit(RoomEvent.TrackUnsubscribed, track)
  fake.emit(RoomEvent.TrackSubscribed, track)
  voice.disconnect()
  assert.equal(removed, 2)
  assert.equal(detached, 2)
})

test('cleanup during publish stops capture immediately and removes a late publication', async () => {
  const { voice, fake, mic, state } = fixture()
  let finishPublish!: (publication: object) => void
  const unpublished: LocalAudioTrack[] = []
  fake.localParticipant.publishTrack = () => new Promise((resolve) => { finishPublish = resolve })
  fake.localParticipant.unpublishTrack = async (track) => { unpublished.push(track) }
  await voice.connect()
  const publishing = voice.setMuted(false)
  await Promise.resolve()
  const closing = voice.disconnect()
  let closed = false
  void closing.then(() => { closed = true })
  assert.equal(mic.stops, 1)
  assert.equal(state().status, 'idle')
  await Promise.resolve()
  assert.equal(closed, false)
  const publication = {}
  fake.localParticipant.getTrackPublication = () => publication
  finishPublish(publication)
  await Promise.all([publishing, closing])
  assert.deepEqual(unpublished, [mic])
  assert.deepEqual(state(), initialVoiceState)
})

test('mount replay and replaced credentials wait for disposal and skip obsolete connection attempts', async () => {
  const page = new EventTarget()
  const slot: VoiceRoomSlot = { current: null, closing: Promise.resolve() }
  const first = fixture()
  const skipped = fixture()
  const latest = fixture()
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
  let finishDisposal!: () => void
  first.fake.dispose = () => new Promise((resolve) => { finishDisposal = resolve })

  const replayCleanup = mountVoiceRoom(page, slot, () => skipped.voice, () => {})
  replayCleanup()
  const cleanupFirst = mountVoiceRoom(page, slot, () => first.voice, () => {})
  await flush()
  assert.equal(first.fake.connects, 1)
  cleanupFirst()
  const cleanupSkipped = mountVoiceRoom(page, slot, () => skipped.voice, () => {})
  cleanupSkipped()
  const cleanupLatest = mountVoiceRoom(page, slot, () => latest.voice, () => {})
  await flush()
  assert.equal(latest.fake.connects, 0)
  finishDisposal()
  await flush()
  assert.equal(skipped.fake.connects, 0)
  assert.equal(latest.fake.connects, 1)
  cleanupLatest()
  await slot.closing
  assert.equal(latest.fake.disconnects, 1)
  assert.equal(slot.current, null)
})

test('BFCache restore reports disconnected and waits for an explicit retry', async () => {
  const page = new EventTarget()
  const slot: VoiceRoomSlot = { current: null, closing: Promise.resolve() }
  const first = fixture()
  const next = fixture()
  const states: VoiceState[] = []
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve))
  const restore = Object.assign(new Event('pageshow'), { persisted: true })
  const stop = mountVoiceRoom(page, slot, () => first.voice, (state) => states.push(state))
  await flush()
  page.dispatchEvent(new Event('pagehide'))
  page.dispatchEvent(restore)
  assert.equal(states.at(-1)?.status, 'disconnected')
  await flush()
  assert.equal(first.fake.connects, 1)
  assert.equal(first.fake.disconnects, 1)
  assert.equal(slot.current, null)

  stop()
  const stopRetry = mountVoiceRoom(page, slot, () => next.voice, () => {})
  await flush()
  assert.equal(next.fake.connects, 1)
  stopRetry()
  const stateCount = states.length
  page.dispatchEvent(new Event('pagehide'))
  page.dispatchEvent(restore)
  assert.equal(states.length, stateCount)
})
