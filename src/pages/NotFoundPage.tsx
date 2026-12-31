import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <main className="route-page">
      <h1>페이지를 찾을 수 없습니다</h1>
      <p>주소를 확인하거나 홈으로 돌아가 주세요.</p>
      <nav aria-label="페이지 이동">
        <Link to="/">홈</Link>
      </nav>
    </main>
  )
}
