import type { ReactNode } from 'react'
import Button from '../../../shared/ui/Button'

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
      <h2 className="mb-2 text-sm font-semibold text-fg-muted">{label}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
      <div ref={onSentinel} className="h-4" />
      {hasMore && (
        <Button variant="secondary" fullWidth onClick={onLoadMore}>
          טען עוד ציטוטים
        </Button>
      )}
    </section>
  )
}
