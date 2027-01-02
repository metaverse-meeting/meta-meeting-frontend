import { useState } from 'react'
import { Navigate, useNavigate, useOutletContext } from 'react-router'
import { CAMPUSES } from '../../metaverse/roundPlaza'
import { LOCAL_DEMO, type AppSession } from '../../session'
import { Field } from './Field'
import { OnboardingScene, StepCard } from './OnboardingLayout'
import { DEMO_EMAIL_CODE } from './onboardingDemo'
import { CODE_LENGTH, formatRemaining, getRequiredPath, isCompleteCode, isEmail, WRONG_CODE_LIMIT } from './onboardingState'
import { updateProgress, useProgress } from './onboardingStore'
import { useApiAction } from './useApiAction'
import { useNow } from './useNow'

type Mail = { address: string; expiresAt: number; resendAt: number; resent: boolean }

// 학교 이메일 입력과 인증번호 확인
export default function VerifyPage() {
  const session = useOutletContext<AppSession>()
  const progress = useProgress()
  const navigate = useNavigate()
  const { pending, error, setError, run } = useApiAction()
  const [school, setSchool] = useState(progress.school)
  const [email, setEmail] = useState('')
  const [invalidField, setInvalidField] = useState<'school' | 'email'>('email')
  const [mail, setMail] = useState<Mail>()
  const [code, setCode] = useState('')
  const [locked, setLocked] = useState(false)
  const now = useNow(Boolean(mail))

  const required = getRequiredPath(progress, 'verify', session.status === 'authenticated')
  if (required) return <Navigate to={required} replace />

  async function sendCode(resent: boolean) {
    const address = email.trim()
    const result = await run((api) => api.sendCode(school.trim(), address))
    if (!result) return
    if (result.status === 'notSchool') {
      setInvalidField('email')
      setError('학교에서 받은 이메일만 쓸 수 있어요.')
      return
    }
    // 다른 메일로 다시 인증할 때 이전 인증 결과로 다음 단계에 들어가는 경로 차단
    updateProgress({ verified: false, profileSaved: false })
    const sentAt = performance.now()
    setMail({ address, resent, expiresAt: sentAt + result.expiresInMs, resendAt: sentAt + result.resendInMs })
    setCode('')
    setLocked(false)
  }

  function submitEmail() {
    if (!school.trim()) {
      setInvalidField('school')
      setError('학교 이름을 적어 주세요.')
    } else if (!isEmail(email.trim())) {
      setInvalidField('email')
      setError('학교 메일 주소를 확인해 주세요.')
    } else {
      setInvalidField('email')
      void sendCode(false)
    }
  }

  async function submitCode() {
    if (!isCompleteCode(code)) {
      setError(`인증번호 ${CODE_LENGTH}자리를 적어 주세요.`)
      return
    }
    const result = await run((api) => api.verifyCode(code))
    if (!result) return
    if (result.status === 'verified') {
      updateProgress({ verified: true, school: school.trim() })
      navigate('/onboarding/profile')
    } else if (result.status === 'wrong') {
      setError(`코드가 맞지 않아요. 다시 확인해 주세요. (${result.attempts}/${WRONG_CODE_LIMIT})`)
    } else if (result.status === 'locked') {
      setLocked(true)
      setError(`${WRONG_CODE_LIMIT}번 틀렸어요. 인증번호를 다시 받아 주세요.`)
    } else {
      setError('인증번호가 만료됐어요. 다시 받아 주세요.')
    }
  }

  if (!mail) return (
    <OnboardingScene demoHint={LOCAL_DEMO && '실제 메일은 발송되지 않아요. .ac.kr로 끝나는 임의의 주소를 쓰세요'}>
      <StepCard step={2} screen="email" title="학교 이메일을 입력할게요" description="이메일은 인증에만 쓰고 다른 참가자에게 보이지 않아요"
        onSubmit={submitEmail} actions={<>
          <button type="button" className="ui-button onboarding-back" onClick={() => navigate('/entry')}>이전</button>
          <button type="submit" className="ui-button ui-primary" disabled={pending}>{pending ? '보내는 중' : '인증번호 받기'}</button>
        </>}>
        <Field label="학교" placeholder="학교 이름 검색" list="onboarding-schools" autoComplete="organization" value={school}
          error={invalidField === 'school' ? error : undefined} onChange={(event) => { setSchool(event.target.value); setError(undefined) }} />
        <datalist id="onboarding-schools">{CAMPUSES.map(({ key, name }) => <option key={key} value={name} />)}</datalist>
        <Field label="학교 메일" type="email" placeholder="학교 메일 주소" autoComplete="email" autoCapitalize="none" value={email}
          error={invalidField === 'email' ? error : undefined} onChange={(event) => { setEmail(event.target.value); setError(undefined) }} />
      </StepCard>
    </OnboardingScene>
  )

  const expired = now >= mail.expiresAt
  const resendIn = Math.ceil((mail.resendAt - now) / 1000)
  return (
    <OnboardingScene demoHint={LOCAL_DEMO && `인증번호 ${DEMO_EMAIL_CODE}`}>
      <StepCard step={2} screen="code" title={`인증번호 ${CODE_LENGTH}자리를 입력해 주세요`} description={`${mail.address}로 ${mail.resent ? '다시 ' : ''}보냈어요.`}
        onSubmit={() => void submitCode()} actions={<>
          <button type="button" className="ui-button onboarding-back" onClick={() => { setMail(undefined); setError(undefined) }}>이전</button>
          <button type="submit" className="ui-button ui-primary" disabled={pending || expired || locked}>확인</button>
        </>}>
        <Field label="인증번호" hideLabel placeholder={`코드 ${CODE_LENGTH}자리`} inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH}
          value={code} onChange={(event) => { setCode(event.target.value.trim()); if (!locked) setError(undefined) }}
          error={expired ? '인증번호가 만료됐어요. 다시 받아 주세요.' : error}
          side={<span className="onboarding-timer" role="timer" aria-label="남은 시간">{formatRemaining(mail.expiresAt - now)}</span>}
          note={resendIn > 0 && !expired && !locked ? <span>{resendIn}초 뒤 다시 보낼 수 있어요</span> : <span>
            {!error && !expired && '메일이 안 왔나요? '}
            <button type="button" className="onboarding-link ui-focus" disabled={pending || resendIn > 0} onClick={() => void sendCode(true)}>재전송</button>
            {resendIn > 0 && ` (${resendIn}초 뒤)`}
          </span>} />
      </StepCard>
    </OnboardingScene>
  )
}
