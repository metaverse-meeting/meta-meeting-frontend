import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import LandingPage from './pages/LandingPage'
import EntryPage from './pages/EntryPage'
import VerifyPage from './pages/onboarding/VerifyPage'
import ProfilePage from './pages/onboarding/ProfilePage'
import MicPage from './pages/onboarding/MicPage'
import NotFoundPage from './pages/NotFoundPage'
import { LOCAL_DEMO, type AppSession } from './session'

import { getCompletedProfile } from './pages/onboarding/onboardingState'
import { useProgress } from './pages/onboarding/onboardingStore'

const MetaversePage = lazy(() => import('./pages/MetaversePage'))
const INITIAL_SESSION: AppSession = { status: 'unavailable' }

// 서버 세션과 개발 시연을 구분하는 메타버스 진입 판정
function MetaverseRoute({ session }: { session: AppSession }) {
  const progress = useProgress()
  const authenticated = session.status === 'authenticated' ? session : undefined
  if (!LOCAL_DEMO && !authenticated) {
    return session.status === 'checking'
      ? <main className="route-page"><p role="status">입장 상태 확인 중</p></main>
      : <Navigate to="/entry" replace />
  }
  if (authenticated && !authenticated.onboardingComplete) return <Navigate to="/onboarding/verify" replace />

  const demoProfile = LOCAL_DEMO && !authenticated ? getCompletedProfile(progress) : undefined
  return <Suspense fallback={<main className="route-page"><p role="status">메타버스 불러오는 중</p></main>}>
    <MetaversePage key={authenticated?.user.id ?? (demoProfile ? 'onboarded' : 'direct')} session={authenticated} demoProfile={demoProfile} />
  </Suspense>
}

// 페이지 라우팅과 검증된 상위 세션 전달
export default function App({ session = INITIAL_SESSION }: { session?: AppSession }) {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Outlet context={session} />}>
          <Route index element={<LandingPage />} />
          <Route path="entry" element={<EntryPage />} />
          <Route path="onboarding/verify" element={<VerifyPage />} />
          <Route path="onboarding/profile" element={<ProfilePage />} />
          <Route path="onboarding/mic" element={<MicPage />} />
          <Route path="metaverse" element={<MetaverseRoute session={session} />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
