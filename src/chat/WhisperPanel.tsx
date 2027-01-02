import { getDemoAvatarId, WORLD_AVATAR_ART } from '../assets/designAssets'
import sendIcon from '../assets/plaza/send.svg'
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch } from 'react'
import { CHAT_MAX_LENGTH, readChatText } from '../metaverse/prototypeProtocol'
import { updateWhisper, type WhisperPeer, type WhisperState } from './whisperDemo'

type Props = {
  peer: WhisperPeer
  nearby: boolean
  checkNearby: (peer: WhisperPeer) => boolean
  state: WhisperState
  dispatch: Dispatch<Parameters<typeof updateWhisper>[1]>
  onClose: () => void
  onFocusChange: (focused: boolean) => void
  onReturnToGame: () => void
  onReport: () => void
}

function WhisperForm({ onSend, onFocusChange, onReturnToGame }: {
  onSend: (text: string) => void
  onFocusChange: Props['onFocusChange']
  onReturnToGame: Props['onReturnToGame']
}) {
  const [draft, setDraft] = useState('')
  const composing = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    const element = form.current
    return () => {
      if (element?.contains(document.activeElement)) {
        onFocusChange(false)
        onReturnToGame()
      }
    }
  }, [onFocusChange, onReturnToGame])
  return (
    <form className="ui-form-row" ref={form} onSubmit={(event) => {
      event.preventDefault()
      const text = readChatText({ text: draft })
      if (composing.current || !text) return
      onSend(text)
      setDraft('')
    }} onFocus={() => onFocusChange(true)} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(false)
    }} onKeyDown={(event) => {
      event.stopPropagation()
      if (event.key === 'Escape' && !composing.current && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
        event.preventDefault()
        onReturnToGame()
      }
    }} onKeyUp={(event) => event.stopPropagation()}>
      <input placeholder="귓속말 메시지" aria-label="귓속말 메시지" className="ui-input" maxLength={CHAT_MAX_LENGTH} value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={() => { composing.current = false }}
        onBlur={() => { composing.current = false }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (!composing.current && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229 && !event.repeat) {
            event.currentTarget.form?.requestSubmit()
          }
        }} />
      <button className="ui-button ui-primary" type="submit" disabled={!readChatText({ text: draft })} aria-label="전송"><img src={sendIcon} width={24} height={24} alt="" /></button>
    </form>
  )
}

// 근접 귓속말 요청과 로컬 대화 표시
export function WhisperPanel({ peer, nearby, checkNearby, state, dispatch, onClose, onFocusChange, onReturnToGame, onReport }: Props) {
  const session = state.session
  const messages = session?.phase === 'active' ? session.messages : undefined
  const log = useRef<HTMLDivElement>(null)
  const deadline = session?.phase === 'pending' ? session.deadline : undefined
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    if (deadline === undefined) return
    const timer = window.setInterval(() => setNow(performance.now()), 200)
    return () => window.clearInterval(timer)
  }, [deadline])
  const seconds = deadline === undefined ? 0 : Math.max(0, Math.min(20, Math.ceil((deadline - now) / 1000)))
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [messages])
  const respond = (type: 'accept' | 'reject') => dispatch({ type, nearby: checkNearby(peer), now: performance.now() })

  return (
    <section className="whisper-panel map-panel ui-stack" data-phase={session?.phase ?? 'preview'} aria-label="귓속말 시연">
      <header>
        <img className="whisper-avatar" src={WORLD_AVATAR_ART[getDemoAvatarId(peer.id)]} alt="" width={40} height={40} />
        <strong>{session?.phase === 'active' ? peer.nickname + '님과 귓속말 중'
          : session?.phase === 'pending' ? peer.nickname + (session.direction === 'incoming' ? '님이 대화하고 싶어 해요' : '님의 답을 기다리고 있어요')
            : peer.nickname + ' · 귓속말 시연'}</strong>
        {session?.phase !== 'pending' && <div className="ui-actions">
          {session?.phase === 'active' && <button className="ui-button" type="button" onClick={onReport}>신고</button>}
          <button className="ui-button" type="button" onClick={onClose}>{session?.phase === 'active' ? '나가기' : '닫기'}</button>
        </div>}
      </header>
      <p>이 탭의 모의 대화입니다. 상대 브라우저로 전송되지 않습니다.</p>
      {state.notice && <p className="ui-status" role="status">{state.notice}</p>}
      {!session && <div className="ui-actions">
        <button className="ui-button" type="button" disabled={!nearby}
          onClick={() => dispatch({ type: 'request', peer, direction: 'outgoing', nearby: checkNearby(peer), now: performance.now() })}>귓속말 요청</button>
        <button className="ui-button" type="button" disabled={!nearby}
          onClick={() => dispatch({ type: 'request', peer, direction: 'incoming', nearby: checkNearby(peer), now: performance.now() })}>요청 받기 시연</button>
        {!nearby && <span>가까이 이동하면 요청할 수 있습니다.</span>}
      </div>}
      {session?.phase === 'pending' && <>
        <p>{seconds}초 안에 {session.direction === 'incoming' ? '응답해 주세요.' : '응답이 없으면 요청이 취소됩니다.'}</p>
        <div className="ui-actions">
          <button className="ui-button ui-accent" type="button" onClick={() => respond('accept')}>
            {session.direction === 'incoming' ? '수락' : '가상 수락'}
          </button>
          <button className="ui-button" type="button" onClick={() => respond('reject')}>
            {session.direction === 'incoming' ? '거절' : '가상 거절'}
          </button>
          {session.direction === 'outgoing' && <button className="ui-button" type="button"
            onClick={() => dispatch({ type: 'end', notice: '요청을 취소했습니다.' })}>요청 취소</button>}
        </div>
      </>}
      {session?.phase === 'active' && <>
        <div ref={log} className="whisper-log ui-stack" role="log" aria-label="로컬 귓속말 기록" tabIndex={0}>
          {session.messages.length === 0 && <p>귓속말을 시작했습니다.</p>}
          {session.messages.map(({ own, text }, index) => <p className={own ? 'whisper-own' : 'whisper-other'} key={index}><strong>{own ? '나' : '가상 응답'} </strong>{text}</p>)}
        </div>
        <WhisperForm onFocusChange={onFocusChange} onReturnToGame={onReturnToGame}
          onSend={(text) => dispatch({ type: 'send', text, nearby: checkNearby(peer) })} />
        <div className="ui-actions">
          <button className="ui-button" type="button" onClick={() => dispatch({ type: 'end', notice: '귓속말을 종료했습니다.' })}>대화 종료</button>
          <button className="ui-button" type="button" onClick={() => dispatch({ type: 'end', notice: '가상 상대가 대화를 종료했습니다.' })}>상대 종료 시연</button>
        </div>
      </>}

    </section>
  )
}
