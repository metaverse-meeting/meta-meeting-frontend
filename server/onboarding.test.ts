import assert from 'node:assert/strict'
import test from 'node:test'
import { getGroupParticipation } from '../src/game/groupLobbyDemo.ts'
import { createOnboardingDemo, DEMO_EMAIL_CODE, DEMO_INVITES, DEMO_TAKEN_NICKNAME } from '../src/pages/onboarding/onboardingDemo.ts'
import {
  formatRemaining, getCompletedProfile, getDetailError, getNicknameError, getRequiredPath, isCompleteCode, isEmail, MBTI_TYPES,
  type ProfileDraft, type Progress,
} from '../src/pages/onboarding/onboardingState.ts'

const draft: ProfileDraft = { gender: 'women', avatar: 'woman-bob', nickname: '별이', major: '경영학과', age: '22', mbti: '', ideal: '' }
const progress: Progress = { invited: false, verified: false, profileSaved: false, school: '', draft }

test('onboarding steps cannot be skipped by opening a later path', () => {
  assert.equal(getRequiredPath(progress, 'mic'), '/entry')
  assert.equal(getRequiredPath(progress, 'verify', true), undefined)
  const invited = { ...progress, invited: true }
  assert.equal(getRequiredPath(invited, 'verify'), undefined)
  assert.equal(getRequiredPath(invited, 'profile'), '/onboarding/verify')
  const verified = { ...invited, verified: true }
  assert.equal(getRequiredPath(verified, 'mic'), '/onboarding/profile')
  assert.equal(getRequiredPath({ ...verified, profileSaved: true }, 'mic'), undefined)
})

test('profile validation covers nickname length, adult age and optional fields', () => {
  assert.match(getNicknameError(' 별 ') ?? '', /2자 이상/)
  assert.equal(getNicknameError('별이'), undefined)
  assert.equal(getNicknameError('가'.repeat(10)), undefined)
  assert.match(getNicknameError('가'.repeat(11)) ?? '', /10자/)
  assert.equal(getDetailError(draft), undefined)
  assert.equal(getDetailError({ ...draft, major: ' ' })?.field, 'major')
  for (const age of ['', '18', '19.5', '-20', '스물']) assert.equal(getDetailError({ ...draft, age })?.field, 'age', age)
  assert.equal(getDetailError({ ...draft, age: '19' }), undefined)
  assert.equal(getDetailError({ ...draft, ideal: '가'.repeat(21) })?.field, 'ideal')
  assert.equal(new Set(MBTI_TYPES).size, 16)
})

test('codes, email and remaining time are formatted for the entry forms', () => {
  assert.equal(isCompleteCode('12345'), false)
  assert.equal(isCompleteCode('123456'), true)
  assert.equal(isEmail('sample@school.ac.kr'), true)
  for (const email of ['sample', 'a@b', 'a b@school.ac.kr', 'a@school..kr']) assert.equal(isEmail(email), false, email)
  assert.equal(formatRemaining(271_001), '4:32')
  assert.equal(formatRemaining(-1), '0:00')
})

test('demo invite opens in place once the event start time passes', async () => {
  let now = 0
  const api = createOnboardingDemo(() => now, 0)
  assert.equal((await api.checkInvite('999999')).status, 'invalid')
  assert.equal((await api.checkInvite(DEMO_INVITES.open)).status, 'open')
  assert.equal((await api.checkInvite(DEMO_INVITES.closed)).status, 'closed')
  assert.deepEqual(await api.checkInvite(DEMO_INVITES.early), { status: 'early', opensInMs: 10_000 })
  now = 10_000
  assert.equal((await api.checkInvite(DEMO_INVITES.early)).status, 'open')
})

test('demo email code locks after five mistakes, expires and recovers with a new code', async () => {
  let now = 0
  const api = createOnboardingDemo(() => now, 0)
  assert.equal((await api.sendCode('학교', 'me@gmail.com')).status, 'notSchool')
  assert.equal((await api.verifyCode(DEMO_EMAIL_CODE)).status, 'expired')
  await api.sendCode('학교', 'me@school.ac.kr')
  for (let attempts = 1; attempts < 5; attempts++) assert.deepEqual(await api.verifyCode('000000'), { status: 'wrong', attempts })
  assert.equal((await api.verifyCode('000000')).status, 'locked')
  assert.equal((await api.verifyCode(DEMO_EMAIL_CODE)).status, 'locked')
  await api.sendCode('학교', 'me@school.ac.kr')
  now = 300_000
  assert.equal((await api.verifyCode(DEMO_EMAIL_CODE)).status, 'expired')
  await api.sendCode('학교', 'me@school.ac.kr')
  assert.equal((await api.verifyCode(DEMO_EMAIL_CODE)).status, 'verified')
  assert.equal((await api.saveProfile({ ...draft, nickname: DEMO_TAKEN_NICKNAME })).status, 'nicknameTaken')
  assert.equal((await api.saveProfile(draft)).status, 'saved')
})

test('only completed onboarding hands a profile to the local metaverse', () => {
  const completed: Progress = {
    invited: true, verified: true, profileSaved: true, school: '인천대학교',
    draft: { ...draft, nickname: ' 별이 ', mbti: 'INFP', ideal: ' ' },
    microphone: 'passed',
  }
  for (const patch of [{ invited: false }, { verified: false }, { profileSaved: false }, { microphone: undefined }]) {
    assert.equal(getCompletedProfile({ ...completed, ...patch }), undefined)
  }
  assert.deepEqual(getCompletedProfile(completed), {
    nickname: '별이', gender: 'women', avatarId: 'woman-bob', school: '인천대학교',
    major: '경영학과', age: 22, mbti: 'INFP', ideal: undefined, microphone: 'passed',
  })
})

test('onboarded group participation requires a passing microphone check and uses the profile seat', () => {
  assert.deepEqual(getGroupParticipation(), { seat: undefined, allowed: true })
  for (const gender of ['women', 'men'] as const) {
    assert.deepEqual(getGroupParticipation({ gender, microphone: 'passed' }), { seat: gender, allowed: true })
    for (const microphone of ['failed', 'skipped'] as const) {
      assert.deepEqual(getGroupParticipation({ gender, microphone }), { seat: gender, allowed: false })
    }
  }
})
