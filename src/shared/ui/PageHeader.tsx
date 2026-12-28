import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import IconButton from './IconButton'
import { cn } from './cn'

interface Props {
  title: ReactNode
  subtitle?: ReactNode
  /** Shows a "חזרה" icon button before the title (on the right in RTL). */
  onBack?: () => void
  /** A control at the end of the row, such as a status note. */
  action?: ReactNode
  /** Keeps the row in view under the app's header, for an action needed anywhere down a long page. */
  sticky?: boolean
}

/** Title row of a screen outside the wizard: optional back button, `h1`, optional subtitle. */
export default function PageHeader({ title, subtitle, onBack, action, sticky }: Props) {
  return (
    <div
      className={cn(
        'flex items-start gap-2',
        // 60px is the app header less its border, so nothing shows between the two
        sticky
          ? 'sticky top-[60px] z-30 -mx-4 -mt-3 mb-3 bg-canvas/90 px-4 py-3 backdrop-blur'
          : 'mb-6',
      )}
    >
      {onBack && <IconButton icon={ChevronRight} label="חזרה" onClick={onBack} className="-ms-2" />}
      <div className="min-w-0 flex-1 pt-1.5">
        <h1 className="text-xl font-bold text-fg">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex min-h-11 shrink-0 items-center">{action}</div>}
    </div>
  )
}
