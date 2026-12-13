import type { ReactNode } from 'react'
import { focusRing } from './Button'
import { cn } from './cn'

export interface SegmentOption<T> {
  value: T
  label: ReactNode
}

interface Props<T> {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Names the group for screen readers. */
  label: string
}

/** One-of-N picker; each segment is a button with aria-pressed, so tests find it by role and name. */
export default function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: Props<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-surface-muted p-1">
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-h-11 flex-1 rounded-lg px-3 text-base font-medium transition-[background-color,color,box-shadow] duration-150',
              focusRing,
              selected ? 'bg-surface text-fg shadow-sm' : 'text-fg-muted hover:text-fg',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
