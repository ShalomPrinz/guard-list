import type { Birthday, Group, Member } from '../../../shared/types'
import { daysInMonth } from './details'

/** How many days ahead a birthday shows on the home page. */
const NEAR_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export interface Month {
  year: number
  month: number // 1-12
}

export interface MonthBirthday {
  member: Member
  birthday: Birthday
  day: number // the day it falls on in that month
}

export interface NearBirthday {
  group: Group
  member: Member
  birthday: Birthday
  days: number // 0 is today
}

/** The day of its month a birthday falls on in a year: 29 February is kept on the 28th in a common year. */
function dayInYear({ day, month }: Birthday, year: number): number {
  return Math.min(day, daysInMonth(month, year))
}

/** Days from today ("YYYY-MM-DD") to the next birthday; counted in UTC, so a clock change can't shift it. */
export function daysUntil(birthday: Birthday, today: string): number {
  const [year, month, day] = today.split('-').map(Number)
  const from = Date.UTC(year, month - 1, day)
  const inYear = (y: number) => Date.UTC(y, birthday.month - 1, dayInYear(birthday, y))
  const next = inYear(year) >= from ? inYear(year) : inYear(year + 1)
  return Math.round((next - from) / DAY_MS)
}

/** Everyone with a birthday in the month, by day; those on one day keep the group's order. */
export function monthBirthdays(members: Member[], { year, month }: Month): MonthBirthday[] {
  return members
    .flatMap((member) => {
      const birthday = member.details?.birthday
      return birthday?.month === month ? [{ member, birthday, day: dayInYear(birthday, year) }] : []
    })
    .sort((a, b) => a.day - b.day)
}

/** The birthdays of today and the coming week in every group, nearest first. */
export function nearBirthdays(groups: Group[], today: string): NearBirthday[] {
  return groups
    .flatMap((group) =>
      group.members.flatMap((member) => {
        const birthday = member.details?.birthday
        if (!birthday) return []
        const days = daysUntil(birthday, today)
        return days <= NEAR_DAYS ? [{ group, member, birthday, days }] : []
      }),
    )
    .sort((a, b) => a.days - b.days)
}

/** "היום", "מחר", "בעוד יומיים", "בעוד 6 ימים". */
export function formatDaysUntil(days: number): string {
  if (days === 0) return 'היום'
  if (days === 1) return 'מחר'
  return days === 2 ? 'בעוד יומיים' : `בעוד ${days} ימים`
}

/** The month of a "YYYY-MM…" text, null when it isn't one. */
export function parseMonth(text: string | null): Month | null {
  const match = text?.match(/^(\d{4})-(0[1-9]|1[0-2])/)
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null
}

export function monthKey({ year, month }: Month): string {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function shiftMonth({ year, month }: Month, by: 1 | -1): Month {
  const date = new Date(Date.UTC(year, month - 1 + by, 1))
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 }
}

/** The empty cells before the 1st in a week that starts on Sunday. */
export function blanksBefore({ year, month }: Month): number {
  return new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
}

/** Where a tap on someone's birthday leads: their ready message. */
export function birthdayPath(groupId: string, memberId: string): string {
  return `/group/${groupId}/message/${encodeURIComponent(memberId)}`
}

/** The group with one member's row open. */
export function memberPath(groupId: string, memberId: string): string {
  return `/group/${groupId}/edit?member=${encodeURIComponent(memberId)}`
}
