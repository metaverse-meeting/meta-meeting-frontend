import { Link } from 'react-router'
import { LOCAL_DEMO } from '../session'

export default function LandingPage() {
  return (
    <main className="route-page">
      <h1>썸플</h1>
      <p>대학생을 위한 메타버스 만남 서비스입니다.</p>
      <nav aria-label="페이지 이동">
        <Link to="/entry">이벤트 입장</Link>
        {LOCAL_DEMO && <Link to="/metaverse">개발용 메타버스</Link>}
      </nav>
    </main>
  )
}
