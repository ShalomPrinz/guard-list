import { useId, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useBodyScrollLock } from '../hooks/useBodyScrollLock'
import IconButton from './IconButton'
import { cn } from './cn'

export type ModalSize = 'full' | 'sheet' | 'dialog'

interface Props {
  onClose: () => void
  title?: string
  children: ReactNode
  /** The actions, kept in view under the scrolling body. */
  footer?: ReactNode
  /** `full` for long writing or a growing list, `sheet` for a few controls or choices, `dialog` for one question or field. */
  size?: ModalSize
}

// A dialog sits in the upper part of the screen, clear of the on-screen keyboard.
const backdrops: Record<ModalSize, string> = {
  full: 'items-stretch sm:items-center sm:p-4',
  sheet: 'items-end sm:items-center sm:p-4',
  dialog: 'items-start px-4 pt-[18dvh]',
}

const panels: Record<ModalSize, string> = {
  full: 'h-full max-w-lg sm:h-[min(100%,48rem)] sm:rounded-2xl sm:border',
  sheet: 'max-h-[90%] max-w-lg rounded-t-3xl border-t sm:rounded-2xl sm:border',
  dialog: 'max-h-[90%] max-w-sm rounded-2xl border',
}

const safeBottom = 'pb-[max(1.25rem,env(safe-area-inset-bottom))]'

export default function Modal({ onClose, title, children, footer, size = 'dialog' }: Props) {
  useBodyScrollLock(true)
  const titleId = useId()
  const full = size === 'full'

  return (
    <div
      className={cn(
        'animate-fadein fixed inset-x-0 bottom-[var(--keyboard)] top-0 z-50 flex justify-center bg-black/40 backdrop-blur-[2px] dark:bg-black/60',
        backdrops[size],
      )}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={cn(
          'relative flex w-full flex-col overflow-hidden border-line bg-surface text-start text-fg shadow-xl',
          panels[size],
        )}
      >
        {title ? (
          <div
            className={cn(
              'flex shrink-0 items-center gap-2 pb-2 pe-2 ps-5',
              full ? 'border-b border-line pt-[max(0.5rem,env(safe-area-inset-top))]' : 'pt-3',
            )}
          >
            <h2 id={titleId} className="min-w-0 flex-1 text-lg font-bold text-fg">
              {title}
            </h2>
            <IconButton icon={X} label="סגור" onClick={onClose} />
          </div>
        ) : (
          <IconButton icon={X} label="סגור" onClick={onClose} className="absolute left-2 top-2" />
        )}
        <div
          className={cn(
            'flex min-h-0 flex-col overflow-y-auto overscroll-contain px-5',
            full && 'grow',
            title && !full ? 'pt-2' : 'pt-5',
            footer ? 'pb-4' : safeBottom,
          )}
        >
          {children}
        </div>
        {footer && (
          <div
            className={cn(
              'flex shrink-0 gap-3 px-5',
              full
                ? 'border-t border-line pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3'
                : cn('pt-1', safeBottom),
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
