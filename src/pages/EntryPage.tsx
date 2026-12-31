import { useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { LOCAL_DEMO, type AppSession } from '../session'
import { Field } from './onboarding/Field'
import { OnboardingScene, StepCard } from './onboarding/OnboardingLayout'
import { DEMO_INVITES } from './onboarding/onboardingDemo'
import { CODE_LENGTH, isCompleteCode } from './onboarding/onboardingState'
import { updateProgress } from './onboarding/onboardingStore'
import { useApiAction } from './onboarding/useApiAction'
import { useNow } from './onboarding/useNow'

type Gate = { status: 'closed' } | { status: 'early'; opensAt: number; opensAtLabel: string }

// 초대 코드와 이벤트 시간 확인
export default function EntryPage() {
  const session = useOutletContext<AppSession>()
  const navigate = useNavigate()
  const { pending, error, setError, run } = useApiAction()
  const [code, setCode] = useState('')
  const [gate, setGate] = useState<Gate>()
  const now = useNow(gate?.status === 'early')

  function enter() {
    updateProgress({ invited: true })
    navigate(session.status === 'authenticated' && session.onboardingComplete ? '/metaverse' : '/onboarding/verify')
  }

  async function submit() {
    if (!isCompleteCode(code)) {
      setError(`초대 코드 ${CODE_LENGTH}자리를 적어 주세요.`)
      return
    }
    const result = await run((api) => api.checkInvite(code))
    if (!result) return
    if (result.status === 'open') enter()
    else if (result.status === 'invalid') setError('코드가 맞지 않아요. 다시 확인해 주세요.')
    else if (result.status === 'closed') setGate({ status: 'closed' })
    else setGate({
      status: 'early',
      opensAt: performance.now() + result.opensInMs,
      opensAtLabel: new Date(Date.now() + result.opensInMs).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }),
    })
  }

  const home = <button type="button" className="ui-button onboarding-back" onClick={() => navigate('/')}>처음으로</button>
  const demoHint = LOCAL_DEMO && <>초대 코드 {DEMO_INVITES.open} (시작 전 {DEMO_INVITES.early}, 마감 {DEMO_INVITES.closed}) <Link to="/metaverse">개발용 메타버스</Link></>

  if (gate?.status === 'closed') return (
    <OnboardingScene demoHint={demoHint}>
      <StepCard step={1} screen="closed" title="오늘의 새 만남은 마감됐어요" description="이미 참여 중이었다면 이어서 들어갈 수 있어요."
        actions={<>{home}<button type="button" className="ui-button ui-primary" onClick={enter}>이어서 입장</button></>} />
    </OnboardingScene>
  )

  if (gate?.status === 'early') {
    const opened = now >= gate.opensAt
    return (
      <OnboardingScene demoHint={demoHint}>
        <StepCard step={1} screen="early" title={opened ? '이제 입장할 수 있어요' : '이벤트 시작 전이에요'}
          description={opened ? '아래 버튼을 눌러 입장해 주세요.' : `${gate.opensAtLabel}에 다시 와주세요.`} onSubmit={() => void submit()}
          actions={<>{home}<button type="submit" className="ui-button ui-primary" disabled={!opened || pending}>입장하기</button></>}>
          {!opened && <p className="onboarding-notice pixel-face">시작 시간이 되면 이 화면에서 바로 입장할 수 있어요.</p>}
          {error && <p className="onboarding-error" role="alert">{error}</p>}
        </StepCard>
      </OnboardingScene>
    )
  }

  return (
    <OnboardingScene demoHint={demoHint}>
      <StepCard step={1} screen="invite" title="초대 코드를 입력해 주세요" description="안내받은 시간대의 코드예요." onSubmit={() => void submit()} actions={<>
        <button type="button" className="ui-button onboarding-back" onClick={() => navigate('/')}>이전</button>
        <button type="submit" className="ui-button ui-primary" disabled={pending}>입장하기</button>
      </>}>
        <Field label="초대 코드" hideLabel placeholder={`코드 ${CODE_LENGTH}자리`} autoComplete="off" autoCapitalize="none" maxLength={CODE_LENGTH}
          value={code} error={error} onChange={(event) => { setCode(event.target.value.trim()); setError(undefined) }} />
      </StepCard>
    </OnboardingScene>
  )
}
