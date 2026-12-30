import { useId, useLayoutEffect, type ReactNode, type RefObject } from 'react'
import './ui.css'

type Props = {
  dialogRef: RefObject<HTMLDialogElement | null>
  title: string
  wide?: boolean
  className?: string
  onClose: () => void
  onRequestClose?: () => void
  children: ReactNode
}

// 공통 모달 열기와 키보드 입력 경계
export function Modal({ dialogRef, title, wide, className, onClose, onRequestClose, children }: Props) {
  const titleId = useId()

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    const title = dialog.querySelector<HTMLElement>('[data-screen-title]') ?? dialog.querySelector<HTMLElement>('h2')
    title?.focus({ preventScroll: true })
  }, [dialogRef])

  return (
    <dialog
      ref={dialogRef}
      className={'ui-modal' + (wide ? ' ui-modal-wide' : '') + (className ? ' ' + className : '')}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (!onRequestClose) return
        event.preventDefault()
        onRequestClose()
      }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Escape' && (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)) {
          event.preventDefault()
        }
      }}
      onKeyUp={(event) => event.stopPropagation()}
    >
      <header className="ui-modal-header"><h2 id={titleId} tabIndex={-1}>{title}</h2></header>
      <div className="ui-modal-body">{children}</div>
      <form className="ui-modal-footer" method="dialog">
        <button className="ui-button" type={onRequestClose ? 'button' : 'submit'} onClick={onRequestClose}>닫기</button>
      </form>
    </dialog>
  )
}
