import { useEffect, useRef, useState } from 'react'
import { useScreenFocus } from '../ui/useScreenFocus'
import { availableCandidates, DEMO_CANDIDATES, type Candidate, type DemoMatching, type MatchingAction } from './demoMatching'
import './matching.css'

type View = { name: 'list' } | { name: 'detail' | 'confirm' | 'request' | 'chat'; candidate: Candidate }
type Props = { state: DemoMatching; dispatch: (action: MatchingAction) => void }

const STATUS = { pending: '응답 대기', accepted: '가상 수락', rejected: '가상 거절' }

function Profile({ candidate, card = false }: { candidate: Candidate; card?: boolean }) {
  const Title = card ? 'h4' : 'h3'
  return (
    <div className="matching-profile">
      <Title data-screen-title={card ? undefined : ''} tabIndex={card ? undefined : -1}>
        <span aria-hidden="true">{candidate.avatar}</span> {candidate.nickname}
      </Title>
      <p className="ui-muted">{candidate.school}</p>
      <ul className="matching-tags" aria-label="특징">{candidate.tags.map((tag) => <li key={tag}>{tag}</li>)}</ul>
    </div>
  )
}

function DemoChat({ state, dispatch, candidate }: Props & { candidate: Candidate }) {
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const composing = useRef(false)
  const messages = state.chats[candidate.id]
  useEffect(() => {
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages])

  return (
    <>
      <h3 data-screen-title tabIndex={-1}>{candidate.nickname} 님과 1:1 채팅 체험</h3>
      <p className="ui-muted">가상 상대방의 자동 응답이 표시됩니다.</p>
      <div className="demo-chat-log ui-stack ui-focus" ref={log} role="log" aria-label="시연 메시지" tabIndex={0}>
        {!messages?.length && <p className="ui-status">메시지를 보내 대화를 시작하세요.</p>}
        {messages?.map(({ sender, text }, index) => (
          <p className="demo-chat-message ui-card" data-own={sender === 'me' ? '' : undefined} key={index}>
            <strong>{sender === 'me' ? '나' : candidate.nickname + ' · 가상'}</strong>{text}
          </p>
        ))}
      </div>
      <form className="demo-chat-form ui-form-row" onSubmit={(event) => {
        event.preventDefault()
        if (composing.current || !draft.trim()) return
        dispatch({ type: 'send', id: candidate.id, text: draft })
        setDraft('')
      }}>
        <input className="ui-input" aria-label="시연 메시지 입력" maxLength={300} value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onCompositionStart={() => { composing.current = true }}
          onCompositionEnd={() => { composing.current = false }}
          onBlur={() => { composing.current = false }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && composing.current) event.preventDefault()
            if (event.key !== 'Enter') return
            event.preventDefault()
            if (!event.repeat && !composing.current && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
              event.currentTarget.form?.requestSubmit()
            }
          }} />
        <button className="ui-button ui-primary" type="submit" disabled={!draft.trim()}>전송</button>
      </form>
    </>
  )
}

export function MatchingDemo({ state, dispatch }: Props) {
  const [view, setView] = useState<View>({ name: 'list' })
  const content = useRef<HTMLDivElement>(null)
  const candidates = availableCandidates(state)
  const requests = DEMO_CANDIDATES.filter(({ id }) => state.requests[id])
  const status = view.name === 'list' ? undefined : state.requests[view.candidate.id]
  useScreenFocus(content, view.name + ':' + (status ?? ''))

  return (
    <div className="matching-content ui-stack" ref={content}>
      {view.name === 'list' && (
        <>
          <h3 data-screen-title tabIndex={-1}>가상 후보</h3>
          <p className="ui-muted">시연용 매칭권으로 가상 후보에게 신청하고 응답을 체험할 수 있습니다.</p>
          <p className="ui-status matching-tickets" role="status">시연용 매칭권 <strong>{state.tickets}장</strong></p>
          {state.tickets === 0 ? <p className="ui-status ui-warning">매칭권이 부족합니다. 대학 게임 부스에서 퀴즈에 성공하면 받을 수 있습니다.</p>
            : candidates.length === 0 ? <p className="ui-status">신청할 수 있는 시연 후보가 없습니다. 보낸 신청은 아래에서 확인할 수 있습니다.</p>
              : <ul className="matching-list ui-stack">{candidates.map((person) => (
                <li className="ui-card ui-stack" key={person.id}><Profile candidate={person} card />
                  <div className="ui-actions">
                    <button className="ui-button" type="button" aria-label={person.nickname + ' 프로필 보기'}
                      onClick={() => setView({ name: 'detail', candidate: person })}>프로필 보기</button>
                  </div>
                </li>
              ))}</ul>}
          <h3>보낸 신청</h3>
          {requests.length === 0 ? <p className="ui-muted">보낸 신청이 없습니다.</p>
            : <ul className="matching-list ui-stack">{requests.map((person) => (
              <li key={person.id}><button className="ui-button" type="button" onClick={() => setView({ name: 'request', candidate: person })}>
                {person.nickname} · {STATUS[state.requests[person.id]!]}
              </button></li>
            ))}</ul>}
        </>
      )}
      {view.name === 'detail' && (
        <>
          <Profile candidate={view.candidate} />
          <p>{view.candidate.bio}</p>
          <div className="ui-actions">
            <button className="ui-button" type="button" onClick={() => setView({ name: 'list' })}>목록으로</button>
            <button className="ui-button ui-primary" type="button" onClick={() => setView({ ...view, name: 'confirm' })}>매칭 신청</button>
          </div>
        </>
      )}
      {view.name === 'confirm' && (
        <>
          <h3 data-screen-title tabIndex={-1}>{view.candidate.nickname} 님에게 신청할까요?</h3>
          <p className="ui-status">신청 시 <strong>시연용 매칭권 1장</strong> 사용 · 현재 {state.tickets}장 보유</p>
          {status && <p className="ui-status ui-warning">이미 이 후보에게 신청했습니다. 보낸 신청에서 확인할 수 있습니다.</p>}
          {!state.tickets && !status && <p className="ui-status ui-warning">사용할 수 있는 매칭권이 없습니다.</p>}
          <div className="ui-actions">
            <button className="ui-button" type="button" onClick={() => setView({ ...view, name: 'detail' })}>프로필로 돌아가기</button>
            <button className="ui-button ui-primary" type="button" disabled={!state.tickets || !!status} onClick={() => {
              dispatch({ type: 'request', id: view.candidate.id })
              setView({ ...view, name: 'request' })
            }}>신청 확인</button>
          </div>
        </>
      )}
      {view.name === 'request' && (
        <>
          <Profile candidate={view.candidate} />
          {status === 'pending' && <p className="ui-status ui-warning" role="status">신청 완료 · 가상 상대방 응답 대기</p>}
          {status === 'accepted' && <p className="ui-status ui-success" role="status">가상 상대방이 수락했습니다. 매칭 성공!</p>}
          {status === 'rejected' && <p className="ui-status ui-error" role="status">가상 상대방이 신청을 거절했습니다.</p>}
          <div className="ui-actions">
            <button className="ui-button" type="button" onClick={() => setView({ name: 'list' })}>목록으로</button>
            {status === 'pending' && <button className="ui-button ui-primary" type="button"
              onClick={() => dispatch({ type: 'respond', id: view.candidate.id })}>가상 응답 확인</button>}
            {status === 'accepted' && <button className="ui-button ui-primary" type="button"
              onClick={() => setView({ ...view, name: 'chat' })}>1:1 채팅 체험</button>}
          </div>
        </>
      )}
      {view.name === 'chat' && status === 'accepted' && (
        <>
          <DemoChat state={state} dispatch={dispatch} candidate={view.candidate} />
          <div className="ui-actions">
            <button className="ui-button" type="button" onClick={() => setView({ ...view, name: 'request' })}>신청 결과로 돌아가기</button>
          </div>
        </>
      )}
    </div>
  )
}
