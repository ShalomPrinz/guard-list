import { CloudOff } from 'lucide-react'
import type { ReactNode } from 'react'
import Button from '../../../shared/ui/Button'

interface Props {
  /** What the screen shows meanwhile, or could not fetch. */
  children: ReactNode
  retrying: boolean
  onRetry: () => void
}

export default function ServerUnreachableNotice({ children, retrying, onRetry }: Props) {
  return (
    <div
      role="status"
      className="animate-fadein mb-4 flex items-center gap-3 rounded-2xl bg-danger-soft py-2 pe-2 ps-4"
    >
      <CloudOff aria-hidden className="h-5 w-5 shrink-0 text-danger-text" />
      <p className="flex-1 text-sm text-danger-text">{children}</p>
      <Button variant="ghost" loading={retrying} onClick={onRetry} className="!text-danger-text">
        נסה שוב
      </Button>
    </div>
  )
}
