import chatIcon from '../assets/plaza/chat.svg'
import collapseIcon from '../assets/plaza/collapse.svg'
import sendIcon from '../assets/plaza/send.svg'
import replyClose from '../assets/plaza/reply-close.svg'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ChatEntry } from '../metaverse/createMultiplayer'
import { CHAT_MAX_LENGTH, readChatText, type ChatResult } from '../metaverse/prototypeProtocol'

const ERROR_MESSAGE = {
  invalid: `메시지는 1~${CHAT_MAX_LENGTH}자로 입력해 주세요.`,
  'rate-limited': '잠시 후 다시 보내 주세요.',
  disconnected: '서버에 연결된 뒤 다시 보내 주세요.',
  unconfirmed: '전송을 확인하지 못했습니다. 채팅 목록을 확인해 주세요.',
}

type ReplyTarget = { id: string; nickname: string; text: string }
type LocalReply = ReplyTarget & { target: ReplyTarget; own: boolean }

type Props = {
  covered?: boolean
  connected: boolean
  entries: ChatEntry[]
  demoReplies?: boolean
  onReport?: () => void
  onSend: (draft: string) => Promise<ChatResult>
  onFocusChange: (focused: boolean) => void
  onReturnToGame: () => void
}

// 공개 채팅 입력과 로컬 답글·알림 표시
export function ChatPanel({ covered, connected, entries, demoReplies, onReport, onSend, onFocusChange, onReturnToGame }: Props) {
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const focusOnOpen = useRef(false)
  const composing = useRef(false)
  const sending = useRef(false)
  const replySequence = useRef(0)
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(true)
  const [replyTarget, setReplyTarget] = useState<ReplyTarget>()
  const [replies, setReplies] = useState<LocalReply[]>([])
  const [notice, setNotice] = useState<{ count: number; target: ReplyTarget }>()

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
    if (covered) return
    window.addEventListener('keydown', openChat)
    return () => window.removeEventListener('keydown', openChat)
  }, [covered, expanded])

  useEffect(() => {
    if (!expanded) return
    if (focusOnOpen.current) {
      focusOnOpen.current = false
      input.current?.focus({ preventScroll: true })
    }
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [covered, entries, expanded, replies])

  function appendReply(target: ReplyTarget, own: boolean, text: string) {
    const entry = { id: 'local-reply-' + ++replySequence.current, nickname: own ? '나' : '시연 참가자', text, target, own }
    setReplies((current) => [...current.slice(-49), entry])
    if (!own) setNotice((current) => ({ count: (current?.count ?? 0) + 1, target }))
  }

  function selectReply(target: ReplyTarget) {
    setReplyTarget({ id: target.id, nickname: target.nickname, text: target.text })
    input.current?.focus({ preventScroll: true })
  }

  // 메시지 제출 및 초안 보존
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const text = readChatText({ text: draft })
    if (composing.current || sending.current || !connected || text === null) return
    if (replyTarget) {
      appendReply(replyTarget, true, text)
      setReplyTarget(undefined)
      setDraft('')
      setError('')
      onReturnToGame()
      return
    }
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
    <section className="chat-panel map-panel" hidden={covered} aria-labelledby="chat-title">
      <div className="chat-heading">
        <h2 id="chat-title"><img src={chatIcon} width={24} height={24} alt="" />전체 채팅</h2>
        {notice && <button className="ui-button" type="button" onClick={() => {
          setExpanded(true)
          setNotice(undefined)
        }}>시연 답글 {notice.count}건 확인</button>}
        <button className="ui-button chat-toggle" type="button" aria-expanded={expanded} aria-controls="chat-content" onClick={() => {
          if (expanded) onReturnToGame()
          setExpanded(!expanded)
        }}>
          <img src={collapseIcon} width={24} height={24} alt="" />
          <span className="map-control-label">{expanded ? '접기' : '펼치기'}</span>
        </button>
      </div>
      {notice && <span className="chat-reply-status" role="status">내 글에 시연 답글이 왔습니다. 대상: {notice.target.text}</span>}
      <div id="chat-content" className="chat-content" hidden={!expanded}>
        <div ref={log} className="chat-log ui-focus" role="log" aria-labelledby="chat-title" tabIndex={0}>
          {entries.length === 0 && replies.length === 0 ? <p>아직 메시지가 없습니다.</p> : (
            <ul>
              {entries.map((entry) => (
                <li key={entry.id} className={entry.kind === 'message' ? (entry.own ? 'chat-own' : '') : 'chat-notice'}>
                  {entry.kind === 'message' ? (
                    <><strong>{entry.nickname}{entry.own && ' (나)'}</strong><div>{entry.text}</div>
                      {demoReplies && <div className="chat-entry-actions">
                        <button className="ui-button" type="button" onClick={() => selectReply(entry)}>답글</button>
                        {entry.own ? <button className="ui-button" type="button"
                          onClick={() => appendReply(entry, false, '내 글에 달린 답글을 시연합니다.')}>답글 알림 시연</button> :
                          <button className="ui-button" type="button" onClick={onReport}>신고</button>}
                      </div>}
                    </>
                  ) : (
                    `${entry.nickname}님이 ${entry.kind === 'join' ? '입장했습니다.' : '퇴장했습니다.'}`
                  )}
                </li>
              ))}
              {replies.map((entry) => <li key={entry.id} className={entry.own ? 'chat-own' : ''}>
                <strong>{entry.nickname} · 로컬 답글</strong>
                <div className="chat-reply-reference">↳ {entry.target.nickname} · {entry.target.text}</div>
                <div>{entry.text}</div>
                <div className="chat-entry-actions">
                  <button className="ui-button" type="button" onClick={() => selectReply(entry)}>답글</button>
                  {entry.own && <button className="ui-button" type="button"
                    onClick={() => appendReply(entry, false, '내 답글에 달린 답글을 시연합니다.')}>답글 알림 시연</button>}
                </div>
              </li>)}
            </ul>
          )}
        </div>
        {replyTarget && <div className="chat-reply-draft">
          <span>{replyTarget.nickname}에게 로컬 답글 · {replyTarget.text}</span>
          <button className="ui-button chat-reply-close" type="button" onClick={() => {
            setReplyTarget(undefined)
            input.current?.focus({ preventScroll: true })
          }}><img src={replyClose} width={20} height={20} alt="" /><span className="map-control-label">답글 취소</span></button>
        </div>}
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
            placeholder={replyTarget ? '답글 입력' : '모두에게 보낼 메시지'}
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
          <button className="ui-button ui-primary chat-send" type="submit" disabled={!connected || pending || readChatText({ text: draft }) === null}>
            <img src={sendIcon} width={24} height={24} alt="" />
            <span className="map-control-label">전송</span>
          </button>
        </form>
        {(!connected || error) && <p className={connected ? 'ui-status ui-error' : 'ui-status'} role="status">{connected ? error : '서버 연결을 기다리는 중입니다.'}</p>}
      </div>
    </section>
  )
}
