import { MONTHS, daysInMonth } from '../logic/details'
import { blanksBefore, type Month, type MonthBirthday } from '../logic/birthdays'
import { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

interface Props {
  month: Month
  /** Today's day when it is in this month. */
  todayDay?: number
  birthdays: MonthBirthday[]
  onPickDay: (day: number) => void
}

/** The month's days; one with a birthday is marked and can be tapped, today is filled or ringed. */
export default function BirthdayMonth({ month, todayDay, birthdays, onPickDay }: Props) {
  const days = Array.from({ length: daysInMonth(month.month, month.year) }, (_, i) => i + 1)

  return (
    <div className="grid grid-cols-7 justify-items-center gap-y-1 text-base text-fg">
      {WEEKDAYS.map((weekday) => (
        <span key={weekday} aria-hidden className="pb-1 text-sm text-fg-muted">
          {weekday}
        </span>
      ))}
      {days.map((day) => {
        const names = birthdays.filter((b) => b.day === day).map((b) => b.member.name)
        const today = day === todayDay
        const cell = {
          'aria-current': today ? ('date' as const) : undefined,
          style: day === 1 ? { gridColumnStart: blanksBefore(month) + 1 } : undefined,
        }
        const circle = 'flex h-10 w-10 items-center justify-center rounded-full'
        if (names.length === 0)
          return (
            <span
              key={day}
              {...cell}
              className={cn(circle, today && 'font-semibold text-accent-text ring-1 ring-accent')}
            >
              {day}
            </span>
          )
        return (
          <button
            key={day}
            type="button"
            {...cell}
            aria-label={`${day} ב${MONTHS[month.month - 1]}, ${names.join(', ')}`}
            onClick={() => onPickDay(day)}
            className={cn(
              circle,
              'font-semibold transition-transform duration-150 active:scale-90',
              // The circle is 40px; the tap area around it is 44px
              'relative after:absolute after:-inset-0.5',
              focusRing,
              today ? 'bg-accent text-white' : 'bg-accent-soft text-accent-text',
            )}
          >
            {day}
          </button>
        )
      })}
    </div>
  )
}
