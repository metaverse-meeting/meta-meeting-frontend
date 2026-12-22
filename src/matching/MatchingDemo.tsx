import { useEffect, useRef, useState } from 'react'
import { availableCandidates, DEMO_CANDIDATES, type Candidate, type DemoMatching, type MatchingAction } from './demoMatching'

type View = { name: 'list' } | { name: 'detail' | 'confirm' | 'request' | 'chat'; candidate: Candidate }
type Props = { state: DemoMatching; dispatch: (action: MatchingAction) => void }

const STATUS = { pending: '응답 대기', accepted: '가상 수락', rejected: '가상 거절' }

function Profile({ candidate }: { candidate: Candidate }) {
  return (
    <>
      <h3><span aria-hidden="true">{candidate.avatar}</span> {candidate.nickname}</h3>
      <p>{candidate.school} · {candidate.tags.join(' · ')}</p>
    </>
  )
}

function DemoChat({ state, dispatch, candidate }: Props & { candidate: Candidate }) {
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const messages = state.chats[candidate.id]
  useEffect(() => {
    const element = log.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages])

  return (
    <>
      <h3>{candidate.nickname} 님과 1:1 채팅 체험</h3>
      <div className="demo-chat-log" ref={log} role="log" aria-label="시연 메시지">
        <p>가상 참가자의 자동 응답이 표시됩니다.</p>
        {messages?.map(({ sender, text }, index) => (
          <p key={index}><strong>{sender === 'me' ? '나' : candidate.nickname + ' · 가상'}</strong> {text}</p>
        ))}
      </div>
      <form className="demo-chat-form" onSubmit={(event) => {
        event.preventDefault()
        if (!draft.trim()) return
        dispatch({ type: 'send', id: candidate.id, text: draft })
        setDraft('')
      }}>
        <input aria-label="시연 메시지 입력" maxLength={300} value={draft} onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault()
          }} />
        <button disabled={!draft.trim()}>전송</button>
      </form>
    </>
  )
}

export function MatchingDemo({ state, dispatch }: Props) {
  const [view, setView] = useState<View>({ name: 'list' })
  const title = useRef<HTMLDivElement>(null)
  const screen = view.name
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [screen])

  const list = () => setView({ name: 'list' })
  const candidates = availableCandidates(state)
  const requests = DEMO_CANDIDATES.filter(({ id }) => state.requests[id])
  const candidate = view.name === 'list' ? null : view.candidate
  const status = candidate ? state.requests[candidate.id] : undefined

  return (
    <div className="matching-content" ref={title} tabIndex={-1}>
      <p role="status">시연용 매칭권 {state.tickets}장</p>
      {view.name === 'list' && (
        <>
          <h3>가상 후보</h3>
          {state.tickets === 0 ? <p>매칭권이 부족합니다. 대학 게임 부스에서 퀴즈에 성공하면 받을 수 있습니다.</p>
            : candidates.length === 0 ? <p>신청할 수 있는 시연 후보가 없습니다.</p>
              : <ul className="matching-list">{candidates.map((person) => (
                <li key={person.id}><Profile candidate={person} />
                  <button type="button" onClick={() => setView({ name: 'detail', candidate: person })}>프로필 보기</button>
                </li>
              ))}</ul>}
          <h3>보낸 신청</h3>
          {requests.length === 0 ? <p>보낸 신청이 없습니다.</p>
            : <ul className="matching-list">{requests.map((person) => (
              <li key={person.id}><button type="button" onClick={() => setView({ name: 'request', candidate: person })}>
                {person.nickname} · {STATUS[state.requests[person.id]!]}
              </button></li>
            ))}</ul>}
        </>
      )}
      {view.name === 'detail' && (
        <>
          <Profile candidate={view.candidate} />
          <p>{view.candidate.bio}</p>
          <button type="button" onClick={() => setView({ ...view, name: 'confirm' })}>매칭 신청</button>
        </>
      )}
      {view.name === 'confirm' && (
        <>
          <h3>{view.candidate.nickname} 님에게 신청할까요?</h3>
          <p>신청하면 시연용 매칭권 1장을 사용합니다.</p>
          <button type="button" disabled={!state.tickets || !!status} onClick={() => {
            dispatch({ type: 'request', id: view.candidate.id })
            setView({ ...view, name: 'request' })
          }}>신청 확인</button>
        </>
      )}
      {view.name === 'request' && (
        <>
          <Profile candidate={view.candidate} />
          {status === 'pending' && (
            <>
              <p>신청 완료 · 가상 상대방 응답 대기</p>
              <button type="button" onClick={() => dispatch({ type: 'respond', id: view.candidate.id })}>가상 응답 확인</button>
            </>
          )}
          {status === 'accepted' && (
            <>
              <p>가상 상대방이 수락했습니다. 매칭 성공!</p>
              <button type="button" onClick={() => setView({ ...view, name: 'chat' })}>1:1 채팅 체험</button>
            </>
          )}
          {status === 'rejected' && <p>가상 상대방이 신청을 거절했습니다.</p>}
        </>
      )}
      {view.name === 'chat' && status === 'accepted' && (
        <DemoChat state={state} dispatch={dispatch} candidate={view.candidate} />
      )}
      {view.name !== 'list' && <button className="matching-back" type="button" onClick={list}>목록으로</button>}
    </div>
  )
}
