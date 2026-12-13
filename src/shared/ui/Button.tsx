import type { ButtonHTMLAttributes } from 'react'
import type { LucideIcon } from 'lucide-react'
import Spinner from './Spinner'
import { cn } from './cn'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'success'
export type ButtonSize = 'md' | 'lg'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Decorative icon before the label; the accessible name stays the label text. */
  icon?: LucideIcon
  /** Decorative icon after the label, e.g. a forward arrow (which points left in RTL). */
  iconEnd?: LucideIcon
  loading?: boolean
  fullWidth?: boolean
}

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white shadow-sm hover:bg-accent/90 active:bg-accent/80',
  secondary: 'border border-line bg-surface text-fg hover:bg-surface-muted active:bg-surface-muted',
  ghost: 'text-fg hover:bg-surface-muted active:bg-surface-muted',
  danger: 'bg-danger text-white shadow-sm hover:bg-danger/90 active:bg-danger/80',
  'danger-soft': 'bg-danger-soft text-danger-text hover:bg-danger/15 active:bg-danger/20',
  success: 'bg-success text-white shadow-sm hover:bg-success/90 active:bg-success/80',
}

const sizes: Record<ButtonSize, string> = {
  md: 'min-h-11 gap-2 rounded-xl px-4 text-base font-medium',
  lg: 'min-h-[52px] gap-2.5 rounded-2xl px-6 text-base font-semibold',
}

export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconEnd: IconEnd,
  loading = false,
  fullWidth = false,
  type = 'button',
  disabled,
  className,
  children,
  ...rest
}: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center transition-[background-color,transform,opacity] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        focusRing,
        variants[variant],
        sizes[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Spinner className="h-5 w-5 shrink-0" />
      ) : (
        Icon && <Icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2} />
      )}
      {children}
      {IconEnd && !loading && <IconEnd aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2} />}
    </button>
  )
}
