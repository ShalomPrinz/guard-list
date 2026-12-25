import { ChevronLeft, Inbox } from 'lucide-react'
import { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'

/** Says how many citations guests sent; opens them. */
export default function GuestInboxRow({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'animate-fadein mb-4 flex min-h-[56px] w-full items-center gap-3 rounded-2xl bg-accent-soft px-4 py-2 text-start text-accent-text transition-opacity duration-150 active:opacity-80',
        focusRing,
      )}
    >
      <Inbox aria-hidden className="h-5 w-5 shrink-0" />
      <span className="flex-1 font-medium">
        {count === 1 ? 'ציטוט אחד מאורח מחכה לך' : `${count} ציטוטים מאורחים מחכים לך`}
      </span>
      <ChevronLeft aria-hidden className="h-5 w-5 shrink-0" />
    </button>
  )
}
