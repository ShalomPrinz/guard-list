import type { ReactNode } from 'react'
import { cn } from './cn'

/** A page's column. It fills the height under the header, so a `grow` child takes the space left over. */
export default function Screen({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'animate-fadein mx-auto flex w-full max-w-lg shrink-0 grow flex-col px-4 py-6',
        className,
      )}
    >
      {children}
    </div>
  )
}
