import { Link } from 'react-router'
import { LOCAL_DEMO } from '../session'

export default function EntryPage() {
  return (
    <main className="route-page">
      <h1>이벤트 입장</h1>
      <p>이벤트 입장 처리는 준비 중입니다.</p>
      <nav aria-label="페이지 이동">
        <Link to="/onboarding/verify">대학 이메일 인증</Link>
        <Link to="/">홈</Link>
        {LOCAL_DEMO && <Link to="/metaverse">개발용 메타버스</Link>}
      </nav>
    </main>
  )
}
