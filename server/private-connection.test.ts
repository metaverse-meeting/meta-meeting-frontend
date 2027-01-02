import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceConnection, CONNECTION_TIMINGS, startConnection, type ConnectionConfig } from '../src/game/connectionDemoState.ts'

const config: ConnectionConfig = { timing: CONNECTION_TIMINGS.standard, candidates: [1, 2, 3], scenario: 'mutual' }

function reachConsent(options = config) {
  const ballot = startConnection(0, options)
  const submitted = advanceConnection(options, ballot, { type: 'submitBallot', target: 1, now: 1 })
  const matched = advanceConnection(options, submitted, { type: 'tick', now: 1201 })
  const pair = advanceConnection(options, matched, { type: 'enterPair', now: 1300 })
  assert.deepEqual(pair, { phase: 'pair', peer: 1, now: 1300, deadlineAt: 301300 })
  return advanceConnection(options, pair, { type: 'tick', now: 301300 })
}

test('ballot rejects invalid and duplicate submissions, supports none and expires at deadline', () => {
  const ballot = startConnection(0, config)
  assert.equal(advanceConnection(config, ballot, { type: 'submitBallot', target: 0, now: 1 }), ballot)
  const submitted = advanceConnection(config, ballot, { type: 'submitBallot', target: null, now: 1 })
  assert.equal(advanceConnection(config, submitted, { type: 'submitBallot', target: 2, now: 2 }), submitted)
  assert.deepEqual(advanceConnection(config, submitted, { type: 'tick', now: 1201 }), { phase: 'unmatched', reason: 'none' })
  assert.deepEqual(advanceConnection(config, ballot, { type: 'submitBallot', target: 1, now: 30000 }),
    { phase: 'unmatched', reason: 'timeout' })
  const noMatch = { ...config, scenario: 'unmatched' } as const
  const chosen = advanceConnection(noMatch, ballot, { type: 'submitBallot', target: 1, now: 1 })
  assert.deepEqual(advanceConnection(noMatch, chosen, { type: 'tick', now: 1201 }), { phase: 'unmatched', reason: 'none' })
})

test('no contact or private vote is present before mutual consent', () => {
  const decide = reachConsent()
  assert.deepEqual(decide, { phase: 'decide', peer: 1, now: 301300, deadlineAt: 361300 })
  assert.equal(advanceConnection(config, decide, { type: 'allowShare', handle: 'local_only', confirmed: false, now: 301301 }), decide)
  assert.equal(advanceConnection(config, decide, { type: 'allowShare', handle: 'bad handle', confirmed: true, now: 301301 }), decide)
  const sent = advanceConnection(config, decide, { type: 'allowShare', handle: 'local_only', confirmed: true, now: 301301 })
  assert.deepEqual(sent, { phase: 'consentSent', peer: 1, now: 301301, deadlineAt: 361300, submittedAt: 301301 })
  const waiting = advanceConnection(config, sent, { type: 'tick', now: 302500 })
  assert.equal('contact' in waiting, false)
  assert.deepEqual(advanceConnection(config, waiting, { type: 'tick', now: 302501 }),
    { phase: 'released', contact: 'sseomple_demo_2' })
})

test('decline and no response both keep contact private', () => {
  for (const scenario of ['decline', 'silent'] as const) {
    const options = { ...config, scenario }
    const decide = reachConsent(options)
    assert.deepEqual(advanceConnection(options, decide, { type: 'keepPrivate', now: 301301 }),
      { phase: 'private', reason: 'declined' })
    const sent = advanceConnection(options, decide, { type: 'allowShare', handle: 'demo.user', confirmed: true, now: 301301 })
    const next = advanceConnection(options, sent, { type: 'tick', now: 302501 })
    assert.equal('contact' in next, false)
    const final = advanceConnection(options, next, { type: 'tick', now: 361300 })
    assert.equal(final.phase, 'private')
    assert.equal('contact' in final, false)
  }
})

test('report ends the pair talk or the decision without revealing contact', () => {
  const decide = reachConsent()
  const pair = { ...decide, phase: 'pair', now: 1300, deadlineAt: 301300 } as typeof decide
  for (const state of [pair, decide]) {
    assert.deepEqual(advanceConnection(config, state, { type: 'report', now: 361300 }), { phase: 'private', reason: 'reported' })
  }
  const ballot = startConnection(0, config)
  assert.equal(advanceConnection(config, ballot, { type: 'report', now: 1 }), ballot)
})
