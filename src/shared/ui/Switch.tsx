import { focusRing } from './Button'
import { cn } from './cn'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}

/** An on/off row: the label and a switch, the whole row 44px tall and tappable. */
export default function Switch({ checked, onChange, label }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-start',
        focusRing,
      )}
    >
      <span className="text-sm text-fg">{label}</span>
      <span
        aria-hidden
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left] duration-200',
            checked ? 'left-[22px]' : 'left-0.5',
          )}
        />
      </span>
    </button>
  )
}
