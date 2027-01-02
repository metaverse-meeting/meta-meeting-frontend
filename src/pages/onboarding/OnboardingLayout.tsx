import { useRef, type ReactNode } from 'react'
import checkDone from '../../assets/onboarding/check-done.svg'
import { useScreenFocus } from '../../ui/useScreenFocus'
import './onboarding.css'

const STEPS = ['입장', '학교 인증', '프로필', '마이크']

// 시계탑 배경과 개발용 안내를 공유하는 입장 화면 틀
export function OnboardingScene({ children, faded, demoHint }: { children: ReactNode; faded?: boolean; demoHint?: ReactNode }) {
  return (
    <main className={faded ? 'onboarding onboarding-faded' : 'onboarding'}>
      <div className="onboarding-backdrop" aria-hidden="true" />
      {children}
      {demoHint && <p className="onboarding-demo">로컬 시연 · {demoHint}</p>}
    </main>
  )
}

// 끝난 단계와 현재 단계를 구분하는 진행 표시
function StepProgress({ current }: { current: number }) {
  return (
    <ol className="onboarding-steps" aria-label="입장 단계">
      {STEPS.map((name, index) => {
        const step = index + 1
        const state = step < current ? 'done' : step === current ? 'current' : 'next'
        return <li key={name} data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
          <span className="onboarding-step-mark pixel-face">{state === 'done' ? <img src={checkDone} width={20} height={20} alt="완료" /> : step}</span>
          <span>{name}</span>
        </li>
      })}
    </ol>
  )
}

type CardProps = {
  step: number
  screen: string
  title: string
  description?: ReactNode
  badge?: ReactNode
  children?: ReactNode
  actions: ReactNode
  onSubmit?: () => void
}

// 단계·제목·본문·버튼 순서의 공통 입장 카드
export function StepCard({ step, screen, title, description, badge, children, actions, onSubmit }: CardProps) {
  const root = useRef<HTMLFormElement>(null)
  useScreenFocus(root, screen)
  return (
    <form className="onboarding-card" ref={root} noValidate onSubmit={(event) => {
      event.preventDefault()
      onSubmit?.()
    }}>
      <StepProgress current={step} />
      <div className="onboarding-body">
        <div className="onboarding-heading">
          <div>
            <h1 data-screen-title tabIndex={-1}>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          {badge}
        </div>
        {children}
      </div>
      <div className="onboarding-actions">{actions}</div>
    </form>
  )
}
