import { focusRing } from './Button'
import { cn } from './cn'

interface Props {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  small?: boolean // for a switch under another one
}

/** An on/off row: the label and a switch, the whole row 44px tall and tappable. */
export default function Switch({ checked, onChange, label, small }: Props) {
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
      <span className="min-w-0 break-words text-sm text-fg">{label}</span>
      <span
        aria-hidden
        className={cn(
          'relative shrink-0 rounded-full transition-colors duration-200',
          small ? 'h-5 w-9' : 'h-6 w-11',
          checked ? 'bg-accent' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 rounded-full bg-white shadow transition-[left] duration-200',
            small ? 'h-4 w-4' : 'h-5 w-5',
            checked ? (small ? 'left-[18px]' : 'left-[22px]') : 'left-0.5',
          )}
        />
      </span>
    </button>
  )
}
