import type { ReactNode } from 'react'

interface Props {
  title: string
  step: number
  total: number
  subtitle?: string
  /** A control beside the title, such as a re-draw button. */
  action?: ReactNode
}

/** Wizard step title with "שלב X מתוך N" and a progress bar that fills from the right in RTL. */
export default function StepHeader({ title, step, total, subtitle, action }: Props) {
  return (
    <div className="mb-6">
      <p className="mb-2 text-sm font-medium text-fg-muted">
        שלב {step} מתוך {total}
      </p>
      <div
        role="progressbar"
        aria-label="התקדמות"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-fg">{title}</h1>
        {action}
      </div>
      {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
    </div>
  )
}
