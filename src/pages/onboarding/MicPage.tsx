import { Link } from 'react-router'

export default function MicPage() {
  return (
    <main className="route-page">
      <h1>마이크 확인</h1>
      <p>마이크 확인은 준비 중입니다.</p>
      <nav aria-label="페이지 이동">
        <Link to="/entry">이벤트 입장으로</Link>
      </nav>
    </main>
  )
}
