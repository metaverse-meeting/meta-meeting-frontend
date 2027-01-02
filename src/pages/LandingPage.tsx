import { Link } from 'react-router'
import { LOCAL_DEMO } from '../session'
import { OnboardingScene } from './onboarding/OnboardingLayout'

const APPLICATION_URL = import.meta.env.VITE_APPLICATION_FORM_URL
const FEATURES = [
  ['광장 대화', '전체 채팅과 귓속말로 바로 이야기'],
  ['2:2 대화', '밸런스 질문과 함께 네 명이 음성으로 15분'],
  ['비밀 선택', '서로 골랐을 때만 알려 드려요'],
  ['1:1과 연결', '5분 대화 후 둘 다 원하면 인스타그램 교환'],
]

// 서비스 소개와 신청·입장 진입점
export default function LandingPage() {
  return (
    <OnboardingScene demoHint={LOCAL_DEMO && <Link to="/metaverse">개발용 메타버스</Link>}>
      <p className="landing-brand">썸플</p>
      <div className="onboarding-card landing-card">
        <div className="onboarding-heading"><div>
          <h1>처음부터 단둘이<br />만나지 않아도 돼요</h1>
          <p>전국 대학생이 가상 캠퍼스에서 만나는 소개팅이에요. 광장에서 바로 이야기하거나, 네 명이 함께하는 대화로 시작해요.</p>
        </div></div>
        <dl className="landing-features">
          {FEATURES.map(([name, text]) => <div key={name} className="pixel-face"><dt>{name}</dt><dd>{text}</dd></div>)}
        </dl>
        <p className="onboarding-notice pixel-face">PC나 휴대폰 브라우저로 접속. 학교 이메일과 마이크 준비.<br />그룹 대화는 한 번에 약 18~25분, 하루 3번까지.</p>
        <div className="onboarding-actions">
          {APPLICATION_URL
            ? <a className="ui-button onboarding-back" href={APPLICATION_URL} target="_blank" rel="noreferrer">참가 신청</a>
            : <button type="button" className="ui-button onboarding-back" disabled>신청 준비 중</button>}
          <Link className="ui-button ui-primary" to="/entry">초대 코드로 입장</Link>
        </div>
        <p className="landing-footnote">일정과 선정 결과는 신청할 때 적은 연락처로 안내</p>
      </div>
    </OnboardingScene>
  )
}
