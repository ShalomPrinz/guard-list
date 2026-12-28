import type { Ref } from 'react'
import { Circle, CircleCheck, Shuffle } from 'lucide-react'
import { pickedClass } from './SwapChooser'
import { formatTime } from '../../../shared/logic/formatting'
import Button, { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'
import type { ScheduledParticipant } from '../../../shared/types'

interface Props {
  warrior: ScheduledParticipant
  rowRef: Ref<HTMLLIElement>
  /** While a swap is being chosen the whole row is a button that picks him. */
  choosing: boolean
  picked: boolean
  onPick: () => void
  onDraw: () => void
}

/** One warrior's slot; its height is the same in both modes, so the list doesn't jump. */
export default function SwapRow({ warrior, rowRef, choosing, picked, onPick, onDraw }: Props) {
  const Mark = picked ? CircleCheck : Circle
  const details = (
    <>
      <span
        dir="ltr"
        className={cn(
          'shrink-0 text-sm tabular-nums',
          picked ? 'text-accent-text' : 'text-fg-muted',
        )}
      >
        {formatTime(warrior.startTime)}–{formatTime(warrior.endTime)}
      </span>
      <span className="min-w-0 flex-1 break-words font-medium">{warrior.name}</span>
    </>
  )
  return (
    <li
      ref={rowRef}
      className={cn(
        'scroll-mt-20 border-b border-line text-fg last:border-b-0',
        choosing ? 'px-2 py-1' : 'flex items-center gap-3 px-4 py-2',
      )}
    >
      {choosing ? (
        <button
          type="button"
          aria-pressed={picked}
          onClick={onPick}
          className={cn(
            'flex min-h-[52px] w-full select-none items-center gap-3 rounded-xl border-2 px-1.5 text-start transition-colors duration-150 active:bg-surface-muted',
            focusRing,
            picked ? pickedClass : 'border-transparent',
          )}
        >
          {details}
          <Mark aria-hidden className={cn('h-5 w-5 shrink-0', !picked && 'text-fg-muted')} />
        </button>
      ) : (
        <>
          {details}
          <Button
            variant="secondary"
            icon={Shuffle}
            aria-label={`החלף את ${warrior.name}`}
            onClick={onDraw}
            className="shrink-0 !px-3"
          >
            החלף
          </Button>
        </>
      )}
    </li>
  )
}
