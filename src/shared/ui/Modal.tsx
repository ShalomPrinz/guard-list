import { useId, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import IconButton from './IconButton'

interface Props {
  onClose: () => void
  title?: string
  children: ReactNode
  maxWidth?: string
}

export default function Modal({ onClose, title, children, maxWidth = 'max-w-lg' }: Props) {
  useBodyScrollLock(true)
  const titleId = useId()

  return (
    <div
      className="animate-fadein fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-3 pt-4 backdrop-blur-[2px] dark:bg-black/60"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={`relative w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-line bg-surface px-5 pb-6 pt-5 text-fg shadow-xl`}
      >
        <IconButton icon={X} label="סגור" onClick={onClose} className="absolute left-2 top-2" />
        {title && (
          <h2 id={titleId} className="mb-5 me-10 text-lg font-bold text-fg">
            {title}
          </h2>
        )}
        {children}
      </div>
    </div>
  )
}
