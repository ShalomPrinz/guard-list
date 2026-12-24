import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

/** The "nothing here" note of a whole screen or full modal, centred in the height its parent leaves. */
export default function EmptyState({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  children: ReactNode
}) {
  return (
    <div className="flex grow flex-col items-center justify-center gap-4 px-6 py-10 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-surface-muted text-fg-muted">
        <Icon aria-hidden className="h-8 w-8" strokeWidth={1.75} />
      </span>
      <p className="max-w-xs text-base text-fg-muted">{children}</p>
    </div>
  )
}
