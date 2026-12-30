import { useId, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Cake, ChevronDown, ChevronLeft } from 'lucide-react'
import type { Group } from '../../../shared/types'
import { useToday } from '../../../shared/hooks/useToday'
import { cn } from '../../../shared/ui/cn'
import { formatBirthday } from '../logic/details'
import { formatDaysUntil, birthdayPath, nearBirthdays, type NearBirthday } from '../logic/birthdays'
import BirthdayRow from './BirthdayRow'

/** What the card says: the person when there is one, else how many and who, nearest first. */
function cardText(near: NearBirthday[]): { title: string; subtitle: string } {
  const [{ member, birthday, days }] = near
  if (near.length === 1) {
    const date = formatBirthday({ day: birthday.day, month: birthday.month })
    return days === 0
      ? { title: `היום יום ההולדת של ${member.name}`, subtitle: date }
      : {
          title: `יום ההולדת של ${member.name}`,
          subtitle: `${formatDaysUntil(days)} · ${date}`,
        }
  }
  if (near.every((n) => n.days === 0))
    return {
      title: `${near.length} ימי הולדת היום`,
      subtitle: near.map((n) => n.member.name).join(', '),
    }
  return {
    title: `${near.length} ימי הולדת קרובים`,
    subtitle: near.map((n) => `${n.member.name} ${formatDaysUntil(n.days)}`).join(', '),
  }
}

/** Home's row for the birthdays of today and the coming week; several fold into one row that opens in place. */
export default function BirthdayCard({ groups }: { groups: Group[] }) {
  const navigate = useNavigate()
  const near = nearBirthdays(groups, useToday())
  const [open, setOpen] = useState(false)
  const listId = useId()
  if (near.length === 0) return null

  const several = near.length > 1
  const expanded = several && open
  const isToday = near[0].days === 0
  const manyGroups = new Set(near.map((n) => n.group.id)).size > 1
  const { title, subtitle } = cardText(near)
  const Chevron = expanded ? ChevronDown : ChevronLeft
  const openPerson = ({ group, member }: NearBirthday) =>
    navigate(birthdayPath(group.id, member.id))

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border bg-surface shadow-sm',
        isToday ? 'border-accent' : 'border-line',
      )}
    >
      <button
        type="button"
        aria-expanded={several ? open : undefined}
        aria-controls={expanded ? listId : undefined}
        onClick={() => (several ? setOpen(!open) : openPerson(near[0]))}
        className={cn(
          'flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-start transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-surface-muted',
          isToday ? 'bg-accent-soft' : 'hover:bg-surface-muted/60',
        )}
      >
        <span
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
            isToday ? 'bg-accent text-white' : 'bg-accent-soft text-accent-text',
          )}
        >
          <Cake aria-hidden className="h-5 w-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-fg">{title}</span>
          {!expanded && <span className="truncate text-sm text-fg-muted">{subtitle}</span>}
        </span>
        <Chevron aria-hidden className="h-5 w-5 shrink-0 text-accent-text" />
      </button>

      {expanded && (
        <ul id={listId} className="animate-fadein divide-y divide-line border-t border-line">
          {near.map((n) => (
            <BirthdayRow
              key={`${n.group.id}/${n.member.id}`}
              name={n.member.name}
              note={manyGroups ? n.group.name : undefined}
              when={formatDaysUntil(n.days)}
              today={n.days === 0}
              onClick={() => openPerson(n)}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
