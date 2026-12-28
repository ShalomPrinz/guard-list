import { X } from 'lucide-react'
import { focusRing } from '../../../shared/ui/Button'
import IconButton from '../../../shared/ui/IconButton'
import { cn } from '../../../shared/ui/cn'

/** The look of a picked warrior, here and in his row. */
export const pickedClass = 'border-accent bg-accent-soft text-accent-text'

interface Props {
  names: string[]
  /** The picked one of `names`. */
  picked: string | null
  /** Who was picked in the list to leave it. */
  leaving: string | null
  onPick: (name: string) => void
  onClose: () => void
}

/** Everyone who can come in, held at the bottom of the screen while the list above it scrolls. */
export default function SwapChooser({ names, picked, leaving, onPick, onClose }: Props) {
  const prompt = leaving
    ? `מי נכנס במקום ${leaving}?`
    : picked
      ? `במקום מי נכנס ${picked}?`
      : 'בחר מי יוצא מהרשימה ומי נכנס מכאן'
  return (
    <section
      aria-label="בחירת חילוף"
      className="animate-fadein sticky bottom-0 z-40 -mx-4 -mb-6 mt-auto rounded-t-3xl border-t border-line bg-surface pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(0_0_0/0.12)]"
    >
      <div className="flex items-center gap-2 pb-1 pe-2 ps-5 pt-2">
        <p aria-live="polite" className="min-w-0 flex-1 break-words font-semibold text-fg">
          {prompt}
        </p>
        <IconButton icon={X} label="סגור" onClick={onClose} />
      </div>
      <ul className="flex max-h-[30dvh] flex-wrap gap-2 overflow-y-auto overscroll-contain px-4 py-1">
        {names.map((name) => (
          <li key={name} className="min-w-0">
            <button
              type="button"
              aria-pressed={name === picked}
              onClick={() => onPick(name)}
              className={cn(
                'min-h-11 max-w-full select-none break-words rounded-xl border-2 px-4 font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98]',
                focusRing,
                name === picked ? pickedClass : 'border-transparent bg-surface-muted text-fg',
              )}
            >
              {name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
