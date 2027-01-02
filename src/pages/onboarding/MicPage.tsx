import { useState } from 'react'
import { Navigate, useNavigate, useOutletContext } from 'react-router'
import { LOCAL_DEMO, type AppSession } from '../../session'
import { OnboardingScene, StepCard } from './OnboardingLayout'
import { getRequiredPath } from './onboardingState'
import { updateProgress, useProgress } from './onboardingStore'
import { useMicCheck, type MicStatus } from './useMicCheck'

const MESSAGES: Record<MicStatus, string> = {
  idle: '버튼을 누르면 브라우저가 마이크 권한을 물어봐요.',
  requesting: '브라우저에서 마이크 사용을 허용해 주세요.',
  listening: '아무 말이나 해 보세요. 소리가 들리면 막대가 움직여요.',
  quiet: '아직 소리가 들리지 않아요. 음소거와 입력 장치를 확인하고 말해 보거나 다시 시도해 주세요.',
  ready: '소리가 잘 들려요. 이제 입장할 수 있어요.',
  denied: '마이크 권한이 꺼져 있어요. 브라우저 주소창의 자물쇠에서 허용한 뒤 다시 시도해 주세요.',
  missing: '마이크를 찾을 수 없어요. 연결 상태와 다른 앱의 사용 여부를 확인해 주세요.',
  unsupported: '이 브라우저에서는 마이크를 쓸 수 없어요. Chrome이나 Safari에서 열어 주세요.',
}

// 광장 입장 전 마이크 점검
export default function MicPage() {
  const session = useOutletContext<AppSession>()
  const progress = useProgress()
  const navigate = useNavigate()
  const { status, level, start } = useMicCheck()
  const [copyNotice, setCopyNotice] = useState<string>()

  const required = getRequiredPath(progress, 'mic', session.status === 'authenticated')
  if (required) return <Navigate to={required} replace />

  async function copyLink() {
    const link = window.location.origin + '/entry'
    try {
      await navigator.clipboard.writeText(link)
      setCopyNotice('링크를 복사했어요.')
    } catch {
      setCopyNotice(`이 주소를 직접 복사해 주세요: ${link}`)
    }
  }

  const failed = status === 'denied' || status === 'missing' || status === 'unsupported'
  const needsHelp = failed || status === 'quiet'
  // 개발용 마이크 점검 결과 전달
  const enter = () => {
    if (LOCAL_DEMO && session.status !== 'authenticated') {
      updateProgress({ microphone: status === 'ready' ? 'passed' : needsHelp ? 'failed' : 'skipped' })
    }
    navigate('/metaverse')
  }
  return (
    <OnboardingScene demoHint={LOCAL_DEMO && '음성 서버에는 연결하지 않아요'}>
      <StepCard step={4} screen="mic" title="마이크를 확인할게요" description="그룹 대화와 1:1은 음성으로 진행돼요. 대화는 녹음하지 않아요."
        actions={needsHelp ? <>
          <button type="button" className="ui-button" onClick={enter}>마이크 없이 광장에서 이야기하기</button>
          {status === 'unsupported'
            ? <button type="button" className="ui-button ui-primary" onClick={() => void copyLink()}>링크 복사</button>
            : <button type="button" className="ui-button ui-primary" onClick={() => void start()}>다시 시도</button>}
        </> : status === 'ready' ? <>
          <button type="button" className="ui-button onboarding-back" onClick={() => void start()}>다시 확인</button>
          <button type="button" className="ui-button ui-primary" onClick={enter}>광장으로 입장</button>
        </> : <button type="button" className="ui-button ui-primary" disabled={status !== 'idle'} onClick={() => void start()}>
          {status === 'idle' ? '마이크 테스트' : '확인 중'}
        </button>}>
        <div className="mic-meter pixel-face" role="meter" aria-label="마이크 소리 크기" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}>
          <span style={{ width: `${level * 100}%` }} />
        </div>
        <p className="onboarding-notice pixel-face" data-tone={failed ? 'error' : status === 'ready' ? 'success' : undefined} role="status">{MESSAGES[status]}</p>
        {needsHelp && <p className="onboarding-notice pixel-face">마이크 없이도 광장에 들어갈 수 있지만 그룹 대화에는 참여할 수 없어요.</p>}
        {LOCAL_DEMO && status === 'idle' && <button type="button" className="ui-button" onClick={enter}>마이크 점검 건너뛰기</button>}
        {copyNotice && status === 'unsupported' && <p role="status">{copyNotice}</p>}
        {!needsHelp && <p className="onboarding-notice pixel-face">휴대폰은 가로로 돌리면 더 편해요. 화면을 잠그거나 다른 앱으로 옮기면 음성이 끊길 수 있어요.</p>}
      </StepCard>
    </OnboardingScene>
  )
}
