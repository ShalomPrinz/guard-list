import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import IconButton from './IconButton'

interface Props {
  title: ReactNode
  subtitle?: ReactNode
  /** Shows a "חזרה" icon button before the title (on the right in RTL). */
  onBack?: () => void
  /** A control at the end of the row, such as a status note. */
  action?: ReactNode
}

/** Title row of a screen outside the wizard: optional back button, `h1`, optional subtitle. */
export default function PageHeader({ title, subtitle, onBack, action }: Props) {
  return (
    <div className="mb-6 flex items-start gap-2">
      {onBack && <IconButton icon={ChevronRight} label="חזרה" onClick={onBack} className="-ms-2" />}
      <div className="min-w-0 flex-1 pt-1.5">
        <h1 className="text-xl font-bold text-fg">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {action && <div className="flex min-h-11 shrink-0 items-center">{action}</div>}
    </div>
  )
}
