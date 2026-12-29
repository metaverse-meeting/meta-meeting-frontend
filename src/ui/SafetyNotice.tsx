import { useState } from 'react'
import { safetyLog } from '../game/safetyEvents'

type Kind = 'report' | 'inquiry'

// 로컬 신고·문의 진입 안내
export function SafetyNotice({ initialKind }: { initialKind?: Kind }) {
  const [kind, setKind] = useState(initialKind)
  function open(next: Kind) {
    if (kind === next) return
    safetyLog.record(next === 'report' ? 'report_opened' : 'inquiry_opened')
    setKind(next)
  }
  return (
    <div className="ui-stack">
      <div className="ui-actions">
        <button className="ui-button" type="button" aria-pressed={kind === 'report'} onClick={() => open('report')}>신고 안내</button>
        <button className="ui-button" type="button" aria-pressed={kind === 'inquiry'} onClick={() => open('inquiry')}>문의 안내</button>
      </div>
      {kind === 'report' && <p role="status">신고 접수는 운영 서버 연결 후 제공됩니다. 대화 중이라면 나가기로 먼저 종료할 수 있습니다.</p>}
      {kind === 'inquiry' && <p role="status">문의 접수는 운영 서버 연결 후 제공됩니다. 연결 문제는 광장에서 연결 상태를 확인해 주세요.</p>}
    </div>
  )
}
