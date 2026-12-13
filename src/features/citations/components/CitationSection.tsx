import type { ReactNode } from 'react'

interface Props {
  label: string
  hasMore: boolean
  onSentinel: (el: HTMLDivElement | null) => void
  onLoadMore: () => void
  children: ReactNode
}

export default function CitationSection({
  label,
  hasMore,
  onSentinel,
  onLoadMore,
  children,
}: Props) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
        {label}
      </h2>
      <ul className="mb-2 flex flex-col gap-2">
        {children}
        <div ref={onSentinel} className="h-4" />
      </ul>
      {hasMore && (
        <button
          onClick={onLoadMore}
          className="mb-4 min-h-[44px] w-full rounded-2xl border border-gray-300 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400"
        >
          טען עוד ציטוטים
        </button>
      )}
    </section>
  )
}
