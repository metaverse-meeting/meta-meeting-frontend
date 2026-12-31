import { Link } from 'react-router'

export default function VerifyPage() {
  return (
    <main className="route-page">
      <h1>대학 이메일 인증</h1>
      <p>이메일 인증은 준비 중입니다.</p>
      <nav aria-label="페이지 이동">
        <Link to="/entry">이벤트 입장으로</Link>
      </nav>
    </main>
  )
}
