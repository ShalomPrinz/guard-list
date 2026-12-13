import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from './cn'

/** A card-styled list whose rows are separated by hairlines. */
export function List({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul
      className={cn(
        'divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-sm',
        className,
      )}
    >
      {children}
    </ul>
  )
}

interface Props {
  title: ReactNode
  subtitle?: ReactNode
  icon?: LucideIcon
  /** Makes the row's main area a button; actions sit beside it, never inside it. */
  onClick?: () => void
  actions?: ReactNode
}

export default function ListRow({ title, subtitle, icon: Icon, onClick, actions }: Props) {
  const body = (
    <>
      {Icon && (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">
          <Icon aria-hidden className="h-5 w-5" />
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium text-fg">{title}</span>
        {subtitle && <span className="truncate text-sm text-fg-muted">{subtitle}</span>}
      </span>
    </>
  )
  const bodyClass = 'flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-start'

  return (
    <li className="flex items-center">
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={cn(
            bodyClass,
            'transition-colors duration-150 hover:bg-surface-muted/60 focus-visible:bg-surface-muted focus-visible:outline-none active:bg-surface-muted',
          )}
        >
          {body}
        </button>
      ) : (
        <div className={bodyClass}>{body}</div>
      )}
      {actions && <div className="flex shrink-0 items-center gap-1 pe-2">{actions}</div>}
    </li>
  )
}
