import { useId, type ComponentProps, type ReactNode } from 'react'

type Props = ComponentProps<'input'> & { label: string; hideLabel?: boolean; counter?: string; side?: ReactNode; error?: string; note?: ReactNode }

// 이름·입력 면·오류를 묶은 입력칸
export function Field({ label, hideLabel, counter, side, error, note, ...input }: Props) {
  const id = useId()
  return (
    <div className="onboarding-field">
      <div className={hideLabel ? 'onboarding-field-head visually-hidden' : 'onboarding-field-head'}>
        <label htmlFor={id}>{label}</label>
        {counter && <span>{counter}</span>}
      </div>
      <div className="onboarding-input pixel-face" data-invalid={error ? true : undefined}>
        <input {...input} id={id} className="ui-input" aria-invalid={Boolean(error)} aria-describedby={error || note ? id + '-note' : undefined} />
        {side}
      </div>
      {(error || note) && <div className="onboarding-field-note" id={id + '-note'}>
        {error && <span className="onboarding-error" role="alert">{error}</span>}
        {note}
      </div>}
    </div>
  )
}
