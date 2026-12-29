// 개발 서버에서만 노출하는 연결 예외 시연 설정
export const SHOW_SAFETY_DEMO = import.meta.env.DEV && new URLSearchParams(window.location.search).get('safetyDemo') === '1'
