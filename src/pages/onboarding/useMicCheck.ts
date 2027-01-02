import { useCallback, useEffect, useRef, useState } from 'react'

export type MicStatus = 'idle' | 'requesting' | 'listening' | 'quiet' | 'ready' | 'denied' | 'missing' | 'unsupported'
const VOICE_LEVEL = 0.12
const QUIET_AFTER_MS = 8000

// 버튼을 누른 뒤에만 시작하는 마이크 권한과 소리 크기 확인. 녹음·전송 없음
export function useMicCheck() {
  const [status, setStatus] = useState<MicStatus>('idle')
  const [level, setLevel] = useState(0)
  const stopCurrent = useRef<() => void>(undefined)

  const stop = useCallback(() => {
    stopCurrent.current?.()
    stopCurrent.current = undefined
  }, [])

  const start = useCallback(async () => {
    stop()
    setLevel(0)
    // 앱 안의 브라우저와 HTTPS가 아닌 주소에는 mediaDevices가 없음
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('unsupported')
      return
    }
    let cancelled = false
    let release = () => {}
    stopCurrent.current = () => {
      cancelled = true
      release()
    }
    setStatus('requesting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const stopTracks = () => stream.getTracks().forEach((track) => track.stop())
      if (cancelled) {
        stopTracks()
        return
      }
      release = stopTracks
      const audio = new AudioContext()
      void audio.resume()
      const analyser = audio.createAnalyser()
      analyser.fftSize = 1024
      audio.createMediaStreamSource(stream).connect(analyser)
      const samples = new Float32Array(analyser.fftSize)
      const interval = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples)
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length)
        const next = Math.min(1, rms * 5)
        setLevel(next)
        if (next >= VOICE_LEVEL) setStatus('ready')
      }, 80)
      // 소리가 없어도 측정은 계속하며 재시도와 입장 선택지를 여는 시점
      const quietTimer = window.setTimeout(() => setStatus((current) => current === 'listening' ? 'quiet' : current), QUIET_AFTER_MS)
      release = () => {
        window.clearInterval(interval)
        window.clearTimeout(quietTimer)
        stopTracks()
        void audio.close()
      }
      stream.getAudioTracks()[0]?.addEventListener('ended', () => {
        if (cancelled) return
        stop()
        setLevel(0)
        setStatus('missing')
      })
      setStatus('listening')
    } catch (error) {
      release()
      if (cancelled) return
      setStatus(error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'missing')
    }
  }, [stop])

  useEffect(() => stop, [stop])

  return { status, level, start }
}
