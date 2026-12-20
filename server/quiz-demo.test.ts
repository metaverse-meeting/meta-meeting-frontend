import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEMO_QUIZ } from '../src/game/quizData.ts'
import { advanceDemo, type QuizState } from '../src/game/demoQuizState.ts'

function start() {
  const queue = advanceDemo(DEMO_QUIZ, { phase: 'intro' }, { type: 'join', now: 0 })
  assert.ok(queue.phase === 'queue')
  assert.equal(queue.demoJoinAt, DEMO_QUIZ.demoJoinMs)
  const starting = advanceDemo(DEMO_QUIZ, queue, { type: 'tick', now: queue.deadline })
  assert.ok(starting.phase === 'starting')
  const question = advanceDemo(DEMO_QUIZ, starting, { type: 'tick', now: starting.deadline })
  assert.ok(question.phase === 'question')
  assert.equal(question.deadline - question.now, DEMO_QUIZ.questionMs)
  return question
}

test('quiz accepts one answer, exposes the simulated response, and rejects stale or late actions', () => {
  const config = DEMO_QUIZ
  const initial = start()
  const selected = advanceDemo(config, initial, { type: 'select', now: initial.now + 1, index: 0, choice: 0 })
  const submitted = advanceDemo(config, selected, { type: 'submit', now: initial.now + 2, index: 0 })
  assert.ok(submitted.phase === 'question')
  assert.equal(submitted.answer, 0)
  assert.equal(advanceDemo(config, submitted, { type: 'select', now: initial.now + 3, index: 0, choice: 1 }), submitted)
  assert.equal(advanceDemo(config, submitted, { type: 'submit', now: initial.now + 4, index: 0 }), submitted)
  const result = advanceDemo(config, submitted, { type: 'tick', now: initial.demoAnswerAt })
  assert.ok(result.phase === 'questionResult')
  assert.equal(result.score, 1)
  assert.equal(result.demoAnswered, true)

  const next = advanceDemo(config, result, { type: 'tick', now: result.deadline })
  assert.ok(next.phase === 'question')
  assert.equal(advanceDemo(config, next, { type: 'submit', now: next.now + 1, index: 0 }), next)
  const nextSelected = advanceDemo(config, next, { type: 'select', now: next.now + 1, index: 1, choice: 2 })
  const expired = advanceDemo(config, nextSelected, { type: 'submit', now: next.deadline, index: 1 })
  assert.ok(expired.phase === 'questionResult')
  assert.equal(expired.answer, null)
  assert.equal(expired.correct, false)
  assert.equal(expired.score, 1)
})

test('final score and ticket issuance advance separately on success and failure', () => {
  for (const [correctCount, demoTickets] of [[3, 1], [3, 0], [2, 1]]) {
    const config = { ...DEMO_QUIZ, demoTickets }
    let state: QuizState = start()
    for (let index = 0; index < config.questions.length; index++) {
      assert.ok(state.phase === 'question')
      const { deadline, demoAnswerAt } = state
      if (index < correctCount) {
        const choice = config.questions[index].correct
        state = advanceDemo(config, state, { type: 'select', now: demoAnswerAt - 1, index, choice })
        state = advanceDemo(config, state, { type: 'submit', now: demoAnswerAt, index })
      } else {
        state = advanceDemo(config, state, { type: 'tick', now: deadline })
      }
      assert.ok(state.phase === 'questionResult')
      state = advanceDemo(config, state, { type: 'tick', now: state.deadline })
    }

    assert.ok(state.phase === 'final')
    assert.equal(state.score, correctCount)
    assert.equal(state.passed, correctCount >= config.passScore)
    if (state.passed && demoTickets > 0) {
      assert.ok(state.ticket.status === 'pending')
      const awarded = advanceDemo(config, state, { type: 'tick', now: state.ticket.at })
      assert.ok(awarded.phase === 'final')
      assert.deepEqual(awarded.ticket, { status: 'issued', count: 1 })
    } else {
      assert.deepEqual(state.ticket, { status: 'none' })
    }
    assert.deepEqual(advanceDemo(config, state, { type: 'exit', now: 1e6 }), { phase: 'closed' })
  }
  assert.equal(start().score, 0)
})
