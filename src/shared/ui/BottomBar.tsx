import type { MouseEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { showPress } from './press'

interface Props {
  children: ReactNode
  /** Shown above the actions, so a validation error appears where the user just tapped. */
  error?: string
}

function handleClick(e: MouseEvent<HTMLElement>) {
  const button = (e.target as Element).closest('button')
  // React also passes on taps in a sheet a bar button opened, which is elsewhere on the page.
  if (button && e.currentTarget.contains(button)) showPress(button)
}

/**
 * Fixed bottom action bar in thumb reach; the spacer keeps the page's last content above it.
 * It lives in the body, outside the screen's fade-in, which would blink every button on each step.
 */
export default function BottomBar({ children, error }: Props) {
  return (
    <>
      <div aria-hidden className="h-24" />
      {createPortal(
        <div
          data-bottom-bar
          onClickCapture={handleClick}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur"
        >
          {error && (
            <p
              role="alert"
              className="animate-fadein mx-auto mb-3 w-full max-w-lg px-4 text-sm font-medium text-danger-text"
            >
              {error}
            </p>
          )}
          <div className="mx-auto flex w-full max-w-lg gap-3 px-4">{children}</div>
        </div>,
        document.body,
      )}
    </>
  )
}
