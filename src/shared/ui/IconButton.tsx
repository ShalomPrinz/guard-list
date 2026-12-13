import type { ButtonHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'
import { focusRing } from './Button'
import { cn } from './cn'

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon
  /** Accessible name and tooltip; the button has no visible text. */
  label: string
  variant?: 'ghost' | 'danger'
}

const variants = {
  ghost: 'text-fg-muted hover:bg-surface-muted hover:text-fg active:bg-surface-muted',
  danger: 'text-fg-muted hover:bg-danger-soft hover:text-danger-text active:bg-danger-soft',
}

export default function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  type = 'button',
  className,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-[background-color,color,transform] duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50',
        focusRing,
        variants[variant],
        className,
      )}
      {...rest}
    >
      <Icon aria-hidden className="h-5 w-5" strokeWidth={2} />
    </button>
  )
}
