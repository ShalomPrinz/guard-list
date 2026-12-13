import type { ReactNode } from 'react'

/** Fixed bottom action bar in thumb reach; the spacer keeps the page's last content above it. */
export default function BottomBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div aria-hidden className="h-24" />
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-lg gap-3 px-4">{children}</div>
      </div>
    </>
  )
}
