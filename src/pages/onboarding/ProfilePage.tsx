import { Link } from 'react-router'

export default function ProfilePage() {
  return (
    <main className="route-page">
      <h1>프로필 설정</h1>
      <p>프로필 등록은 준비 중입니다.</p>
      <nav aria-label="페이지 이동">
        <Link to="/entry">이벤트 입장으로</Link>
      </nav>
    </main>
  )
}
