import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ChatEntry } from '../metaverse/createMultiplayer'
import { CHAT_MAX_LENGTH, readChatText, type ChatResult } from '../metaverse/prototypeProtocol'

const ERROR_MESSAGE = {
  invalid: `메시지는 1~${CHAT_MAX_LENGTH}자로 입력해 주세요.`,
  'rate-limited': '잠시 후 다시 보내 주세요.',
  disconnected: '서버에 연결된 뒤 다시 보내 주세요.',
  unconfirmed: '전송을 확인하지 못했습니다. 채팅 목록을 확인해 주세요.',
}

type Props = {
  connected: boolean
  entries: ChatEntry[]
  onSend: (draft: string) => Promise<ChatResult>
  onFocusChange: (focused: boolean) => void
  onReturnToGame: () => void
}

export function ChatPanel({ connected, entries, onSend, onFocusChange, onReturnToGame }: Props) {
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const focusOnOpen = useRef(false)
  const composing = useRef(false)
  const sending = useRef(false)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(true)

  useEffect(() => {
    // 게임 조작 중 Enter 채팅 단축키
    function openChat(event: KeyboardEvent) {
      if (event.key !== 'Enter' || event.repeat || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return
      const target = event.target
      if (target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('dialog, input, textarea, select, button, a'))) return
      event.preventDefault()
      if (expanded) {
        input.current?.focus({ preventScroll: true })
      } else {
        focusOnOpen.current = true
        setExpanded(true)
      }
    }
    window.addEventListener('keydown', openChat)
    return () => window.removeEventListener('keydown', openChat)
  }, [expanded])

  useEffect(() => {
    if (!expanded) return
    if (focusOnOpen.current) {
      focusOnOpen.current = false
      input.current?.focus({ preventScroll: true })
    }
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [entries, expanded])

  // 메시지 제출 및 초안 보존
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const text = readChatText({ text: draft })
    if (composing.current || sending.current || !connected || text === null) return
    sending.current = true
    setPending(true)
    setError('')
    try {
      const result = await onSend(text)
      if (result === 'sent' || result === 'published') {
        if (input.current?.value === draft && form.contains(document.activeElement)) onReturnToGame()
        setDraft((current) => current === draft ? '' : current)
      } else {
        setError(ERROR_MESSAGE[result])
      }
    } finally {
      sending.current = false
      setPending(false)
    }
  }

  return (
    <section className="chat-panel" aria-labelledby="chat-title">
      <div className="chat-heading">
        <h2 id="chat-title">채팅</h2>
        <button className="ui-button" type="button" aria-expanded={expanded} aria-controls="chat-content" onClick={() => {
          if (expanded) onReturnToGame()
          setExpanded(!expanded)
        }}>
          {expanded ? '접기' : '펼치기'}
        </button>
      </div>
      <div id="chat-content" className="chat-content" hidden={!expanded}>
        <div ref={log} className="chat-log ui-focus" role="log" aria-labelledby="chat-title" tabIndex={0}>
          {entries.length === 0 ? <p>아직 메시지가 없습니다.</p> : (
            <ul>
              {entries.map((entry) => (
                <li key={entry.id} className={entry.kind === 'message' ? (entry.own ? 'chat-own' : '') : 'chat-notice'}>
                  {entry.kind === 'message' ? (
                    <><strong>{entry.nickname}{entry.own && ' (나)'}</strong><div>{entry.text}</div></>
                  ) : (
                    `${entry.nickname}님이 ${entry.kind === 'join' ? '입장했습니다.' : '퇴장했습니다.'}`
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        <form
          className="chat-form ui-form-row"
          onSubmit={submit}
          onFocus={() => onFocusChange(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(false)
          }}
          onKeyDown={(event) => {
            event.stopPropagation()
            if (event.key === 'Escape' && !composing.current && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
              event.preventDefault()
              onReturnToGame()
            }
          }}
          onKeyUp={(event) => event.stopPropagation()}
        >
          <input
            className="ui-input"
            ref={input}
            aria-label="채팅 메시지"
            value={draft}
            maxLength={CHAT_MAX_LENGTH}
            onChange={(event) => setDraft(event.target.value)}
            onCompositionStart={() => { composing.current = true }}
            onCompositionEnd={() => { composing.current = false }}
            onBlur={() => { composing.current = false }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (composing.current || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
              if (!event.repeat) event.currentTarget.form?.requestSubmit()
            }}
          />
          <button className="ui-button ui-primary" type="submit" disabled={!connected || pending || readChatText({ text: draft }) === null}>
            전송
          </button>
        </form>
        {(!connected || error) && <p role="status">{connected ? error : '서버 연결을 기다리는 중입니다.'}</p>}
      </div>
    </section>
  )
}
