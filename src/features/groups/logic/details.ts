import type { Birthday, Member, MemberDetails } from '../../../shared/types'

export const MONTHS = [
  'ינואר',
  'פברואר',
  'מרץ',
  'אפריל',
  'מאי',
  'יוני',
  'יולי',
  'אוגוסט',
  'ספטמבר',
  'אוקטובר',
  'נובמבר',
  'דצמבר',
]

const EARLIEST_YEAR = 1900

/** The birthday fields as the form holds them; '' is not filled in. */
export interface BirthdayDraft {
  day: string
  month: string
  year: string
}

/** Everything the details sheet edits, as typed. */
export interface DetailsDraft {
  birthday: BirthdayDraft
  habits: string[]
  note: string
}

/** How many days a month (1-12) can have; February gives 29 when the year isn't known. */
export function daysInMonth(month: number, year = 2000): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function toDraft(details: MemberDetails = {}): DetailsDraft {
  const { birthday, habits = [], note = '' } = details
  return {
    birthday: {
      day: String(birthday?.day ?? ''),
      month: String(birthday?.month ?? ''),
      year: String(birthday?.year ?? ''),
    },
    habits,
    note,
  }
}

/** The birthday typed, undefined when all three are empty, or what is wrong with it. */
export function readBirthday(
  draft: BirthdayDraft,
  thisYear: number,
): { birthday?: Birthday; error?: string } {
  const day = Number(draft.day)
  const month = Number(draft.month)
  if (!day && !month && !draft.year) return {}
  if (!day || !month) return { error: 'צריך לבחור יום וחודש' }
  if (!draft.year) return { birthday: { day, month } }
  const year = Number(draft.year)
  if (!(year >= EARLIEST_YEAR && year <= thisYear)) return { error: 'שנת הלידה לא תקינה' }
  if (day > daysInMonth(month, year)) return { error: 'אין תאריך כזה בשנה הזו' }
  return { birthday: { day, month, year } }
}

/** Adds one typed habit; blank text and a habit already there (in any case) change nothing. */
export function addHabit(habits: string[], text: string): string[] {
  const habit = text.trim()
  return !habit || findHabit(habits, habit) >= 0 ? habits : [...habits, habit]
}

export function findHabit(habits: string[], text: string): number {
  const wanted = text.trim().toLowerCase()
  return habits.findIndex((h) => h.toLowerCase() === wanted)
}

/** Only what is filled in, or undefined when nothing is. */
export function toDetails(
  birthday: Birthday | undefined,
  habits: string[],
  note: string,
): MemberDetails | undefined {
  const details: MemberDetails = {
    ...(birthday && { birthday }),
    ...(habits.length > 0 && { habits }),
    ...(note.trim() && { note: note.trim() }),
  }
  return Object.keys(details).length > 0 ? details : undefined
}

/**
 * The member as saved now, with only what the edit changed from `opened`: whatever someone who shares the
 * group did meanwhile stays, down to a single habit.
 */
export function applyEdit(
  now: Member,
  opened: Member,
  edited: Pick<Member, 'name' | 'details'>,
): Member {
  const [is, was, to] = [now, opened, edited].map((m) => m.details ?? {})
  const pick = <K extends keyof MemberDetails>(field: K) =>
    JSON.stringify(to[field]) === JSON.stringify(was[field]) ? is[field] : to[field]
  const [wasHabits, toHabits] = [was.habits ?? [], to.habits ?? []]
  const habits = toHabits
    .filter((h) => !wasHabits.includes(h))
    .reduce(
      addHabit,
      (is.habits ?? []).filter((h) => toHabits.includes(h) || !wasHabits.includes(h)),
    )
  return {
    ...now,
    name: edited.name === opened.name ? now.name : edited.name,
    details: toDetails(pick('birthday'), habits, pick('note') ?? ''),
  }
}

/** "DD/MM/YYYY", or "DD/MM" without a year. */
export function formatBirthday({ day, month, year }: Birthday): string {
  const dayAndMonth = [day, month].map((n) => String(n).padStart(2, '0')).join('/')
  return year ? `${dayAndMonth}/${year}` : dayAndMonth
}
