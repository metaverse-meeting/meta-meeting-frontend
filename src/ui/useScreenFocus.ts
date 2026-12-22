import { useLayoutEffect, type RefObject } from 'react'

// 화면 전환 시 스크롤 및 제목 포커스 복원
export function useScreenFocus(root: RefObject<HTMLElement | null>, screen: string) {
  useLayoutEffect(() => {
    const element = root.current
    const scrollArea = element?.closest('.ui-modal-body')
    if (scrollArea) scrollArea.scrollTop = 0
    element?.querySelector<HTMLElement>('[data-screen-title]')?.focus({ preventScroll: true })
  }, [root, screen])
}
