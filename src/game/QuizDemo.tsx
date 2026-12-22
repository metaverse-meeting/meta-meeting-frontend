import { useEffect, useRef } from 'react'
import { DEMO_QUIZ, type QuizConfig } from './quizData'
import type { QuizState } from './demoQuizState'
import { useDemoQuiz } from './useDemoQuiz'
import { useScreenFocus } from '../ui/useScreenFocus'
import './quiz.css'

type Props = {
  state: QuizState
  config: QuizConfig
  onJoin: () => void
  onSelect: (index: number, choice: number) => void
  onSubmit: (index: number) => void
  onExit: () => void
}

const secondsLeft = (deadline: number, now: number) => Math.ceil(Math.max(0, deadline - now) / 1000)

function QuizScreen({ state, config, onJoin, onSelect, onSubmit, onExit }: Props) {
  const participantCount = 1 + config.demoParticipants.length
  switch (state.phase) {
    case 'intro':
      return (
        <>
          <h3 data-screen-title tabIndex={-1}>광장 상식 퀴즈</h3>
          <p>나와 가상 참가자 {config.demoParticipants.length}명이 {config.questions.length}문항에 도전합니다.</p>
          <p>문제당 {config.questionMs / 1000}초 · {config.passScore}점 이상 성공</p>
          <div className="ui-actions"><button className="ui-button ui-primary" type="button" onClick={onJoin}>참가</button></div>
        </>
      )
    case 'queue': {
      const demoJoined = state.now >= state.demoJoinAt
      return (
        <>
          <h3 data-screen-title tabIndex={-1}>참가 대기</h3>
          <p className="ui-status" role="status">참가자 {demoJoined ? participantCount : 1} / {participantCount}</p>
          <ul className="ui-card">
            <li>나 · 준비 완료</li>
            {config.demoParticipants.map((name) => <li key={name}>{name} · {demoJoined ? '준비 완료' : '입장 대기'}</li>)}
          </ul>
        </>
      )
    }
    case 'starting':
      return <><h3 data-screen-title tabIndex={-1}>게임 시작</h3><p role="timer">{secondsLeft(state.deadline, state.now)}초 후 첫 문제가 시작됩니다.</p></>
    case 'question': {
      const question = config.questions[state.index]
      const remaining = secondsLeft(state.deadline, state.now)
      const demoAnswered = state.now >= state.demoAnswerAt
      return (
        <>
          <div className="quiz-meta">
            <span>문제 {state.index + 1} / {config.questions.length}</span>
            <span className={remaining <= 5 ? 'quiz-timer ui-status ui-warning' : 'quiz-timer ui-status'} role="timer">
              <progress aria-label="문제 남은 시간" value={remaining} max={config.questionMs / 1000} />
              남은 시간 {remaining}초
            </span>
          </div>
          <form className="ui-stack" onSubmit={(event) => { event.preventDefault(); onSubmit(state.index) }}>
            <fieldset disabled={state.answer !== null}>
              <legend data-screen-title tabIndex={-1}>{question.prompt}</legend>
              {question.choices.map((choice, index) => (
                <label className="quiz-choice" key={choice}>
                  <input
                    type="radio" name="quiz-choice" checked={state.selected === index}
                    onChange={() => onSelect(state.index, index)}
                  />
                  {choice}
                </label>
              ))}
            </fieldset>
            <p className="ui-status" role="status">
              응답 {(state.answer === null ? 0 : 1) + (demoAnswered ? config.demoParticipants.length : 0)} / {participantCount}
              {' · '}가상 참가자 {demoAnswered ? '제출 완료' : '응답 대기'}
            </p>
            <div className="ui-actions"><button className="ui-button ui-primary" type="submit" disabled={state.selected === null || state.answer !== null}>
              {state.answer === null ? '답안 제출' : '제출 완료'}
            </button></div>
          </form>
        </>
      )
    }
    case 'questionResult': {
      const question = config.questions[state.index]
      return (
        <>
          <h3 data-screen-title tabIndex={-1}>문제 {state.index + 1} 결과</h3>
          <p className={state.correct ? 'ui-status ui-success' : 'ui-status ui-error'}>{state.correct ? '정답입니다.' : state.answer === null ? '시간 초과로 미응답 처리했습니다.' : '오답입니다.'}</p>
          <dl className="ui-card">
            <div><dt>정답</dt><dd>{question.choices[question.correct]}</dd></div>
            <div><dt>내 선택</dt><dd>{state.answer === null ? '미응답' : question.choices[state.answer]}</dd></div>
            <div><dt>가상 참가자</dt><dd>{state.demoAnswered ? question.choices[question.demoAnswer] : '미응답'}</dd></div>
            <div><dt>누적 점수</dt><dd>{state.score}점</dd></div>
          </dl>
          <p role="timer">{secondsLeft(state.deadline, state.now)}초 후 {state.index + 1 === config.questions.length ? '최종 결과' : '다음 문제'}로 이동합니다.</p>
        </>
      )
    }
    case 'final':
      return (
        <>
          <h3 data-screen-title tabIndex={-1}>{state.passed ? '퀴즈 성공' : '퀴즈 실패'}</h3>
          <p className="quiz-score ui-card">총 {config.questions.length}문항 · 최종 점수 <strong>{state.score}점</strong></p>
          <p className={state.ticket.status === 'issued' ? 'ui-status ui-success quiz-ticket-awarded' : 'ui-status'} role="status">
            {state.ticket.status === 'issued' ? `시연용 매칭권 ${state.ticket.count}장 획득`
              : state.ticket.status === 'pending' ? '시연용 매칭권 결과 확인 중'
              : '획득한 시연용 매칭권이 없습니다.'}
          </p>
          <div className="ui-actions"><button className="ui-button ui-primary" type="button" disabled={state.ticket.status === 'pending'} onClick={onExit}>대학 공간으로 돌아가기</button></div>
        </>
      )
    case 'closed':
      return null
  }
}

export function QuizDemo({ onClose, onAward }: { onClose: () => void; onAward: (count: number) => void }) {
  const { state, send } = useDemoQuiz()
  const content = useRef<HTMLDivElement>(null)
  const { phase } = state
  useScreenFocus(content, 'index' in state ? phase + ':' + state.index : phase)
  const credited = useRef(false)
  const ticketCount = state.phase === 'final' && state.ticket.status === 'issued' ? state.ticket.count : 0

  useEffect(() => {
    if (!ticketCount || credited.current) return
    credited.current = true
    onAward(ticketCount)
  }, [onAward, ticketCount])

  useEffect(() => {
    if (phase === 'closed') onClose()
  }, [onClose, phase])

  return (
    <div className="quiz-content ui-stack" ref={content}>
      <QuizScreen
        state={state}
        config={DEMO_QUIZ}
        onJoin={() => send({ type: 'join' })}
        onSelect={(index, choice) => send({ type: 'select', index, choice })}
        onSubmit={(index) => send({ type: 'submit', index })}
        onExit={() => send({ type: 'exit' })}
      />
    </div>
  )
}
