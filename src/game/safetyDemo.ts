// 개발 서버에서만 노출하는 연결 예외 시연 설정
export function isSafetyDemoEnabled() {
  return import.meta.env.DEV && new URLSearchParams(window.location.search).get('safetyDemo') === '1'
}
