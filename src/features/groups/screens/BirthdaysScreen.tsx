import { useEffect, useRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Cake, ChevronLeft, ChevronRight } from 'lucide-react'
import { useToday } from '../../../shared/hooks/useToday'
import EmptyState from '../../../shared/ui/EmptyState'
import IconButton from '../../../shared/ui/IconButton'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import { flash } from '../../../shared/ui/motion'
import BirthdayPushCard from '../../birthday-push/components/BirthdayPushCard'
import BirthdayMonth from '../components/BirthdayMonth'
import BirthdayRow from '../components/BirthdayRow'
import { useGroup } from '../hooks/useGroups'
import { birthdayPath, monthBirthdays, monthKey, parseMonth, shiftMonth } from '../logic/birthdays'
import { MONTHS, formatBirthday } from '../logic/details'

/** The group's birthdays month by month; the month shown is in the URL, so coming back returns to it. */
export default function BirthdaysScreen() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const group = useGroup(groupId)
  const today = useToday()
  const rowRefs = useRef(new Map<string, HTMLLIElement>())

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  if (!group) return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />

  const month = parseMonth(params.get('month')) ?? parseMonth(today)!
  const monthName = MONTHS[month.month - 1]
  const birthdays = monthBirthdays(group.members, month)
  const todayDay = today.startsWith(monthKey(month)) ? Number(today.slice(8)) : undefined

  const move = (by: 1 | -1) =>
    setParams({ month: monthKey(shiftMonth(month, by)) }, { replace: true })

  /** Points at the day's people in the list below. */
  function pickDay(day: number) {
    const rows = birthdays
      .filter((b) => b.day === day)
      .flatMap((b) => rowRefs.current.get(b.member.id) ?? [])
    rows[0]?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    rows.forEach(flash)
  }

  return (
    <Screen>
      <PageHeader title="ימי הולדת" onBack={() => navigate(`/group/${group.id}/edit`)} />

      {!group.members.some((m) => m.details?.birthday) ? (
        <EmptyState icon={Cake}>
          אין עדיין ימי הולדת. אפשר להוסיף תאריך בעריכה של כל חבר בקבוצה.
        </EmptyState>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between">
            <IconButton icon={ChevronRight} label="חודש קודם" onClick={() => move(-1)} />
            <h2 aria-live="polite" className="text-base font-semibold text-fg">
              {monthName} {month.year}
            </h2>
            <IconButton icon={ChevronLeft} label="חודש הבא" onClick={() => move(1)} />
          </div>

          <BirthdayMonth
            month={month}
            todayDay={todayDay}
            birthdays={birthdays}
            onPickDay={pickDay}
          />

          {birthdays.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-line px-4 py-3 text-center text-sm text-fg-muted">
              אין ימי הולדת ב{monthName}
            </p>
          ) : (
            <List className="mt-5">
              {birthdays.map(({ member, birthday, day }) => (
                <BirthdayRow
                  key={member.id}
                  rowRef={(row) => {
                    if (row) rowRefs.current.set(member.id, row)
                    else rowRefs.current.delete(member.id)
                  }}
                  name={member.name}
                  when={
                    day === todayDay
                      ? 'היום'
                      : formatBirthday({ day: birthday.day, month: birthday.month })
                  }
                  today={day === todayDay}
                  onClick={() => navigate(birthdayPath(group.id, member.id))}
                />
              ))}
            </List>
          )}
        </>
      )}
      <BirthdayPushCard />
    </Screen>
  )
}
