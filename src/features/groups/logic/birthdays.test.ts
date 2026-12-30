import { describe, it, expect } from 'vitest'
import type { Birthday, Group, Member } from '../../../shared/types'
import {
  blanksBefore,
  daysUntil,
  formatDaysUntil,
  monthBirthdays,
  monthKey,
  nearBirthdays,
  parseMonth,
  shiftMonth,
} from './birthdays'

const member = (name: string, birthday?: Birthday): Member => ({
  id: name,
  name,
  availability: 'base',
  details: birthday && { birthday },
})
const group = (id: string, members: Member[]): Group => ({ id, name: id, members, createdAt: '' })

describe('daysUntil', () => {
  it.each([
    ['today', { day: 30, month: 12 }, '2026-12-30', 0],
    ['over the turn of the year', { day: 5, month: 1 }, '2026-12-30', 6],
    ['yesterday, so next year', { day: 29, month: 12 }, '2026-12-30', 364],
    ['over the spring clock change', { day: 28, month: 3 }, '2026-03-26', 2],
    ['a birth year changes nothing', { day: 31, month: 12, year: 2004 }, '2026-12-30', 1],
    ['29 February in a leap year', { day: 29, month: 2 }, '2028-02-28', 1],
    ['29 February in a common year', { day: 29, month: 2 }, '2027-02-28', 0],
    ['29 February the day after it was kept', { day: 29, month: 2 }, '2027-03-01', 365],
  ])('%s', (_, birthday, today, days) => {
    expect(daysUntil(birthday, today)).toBe(days)
  })
})

describe('monthBirthdays', () => {
  it('lists the month by day, in the group order on one day, without the rest', () => {
    const members = [
      member('late', { day: 19, month: 12 }),
      member('none'),
      member('first', { day: 8, month: 12 }),
      member('second', { day: 8, month: 12 }),
      member('other month', { day: 8, month: 11 }),
    ]
    const found = monthBirthdays(members, { year: 2026, month: 12 })
    expect(found.map((b) => [b.member.name, b.day])).toEqual([
      ['first', 8],
      ['second', 8],
      ['late', 19],
    ])
  })

  it('puts 29 February on the 28th only in a common year', () => {
    const members = [member('leap', { day: 29, month: 2 })]
    expect(monthBirthdays(members, { year: 2027, month: 2 })[0].day).toBe(28)
    expect(monthBirthdays(members, { year: 2028, month: 2 })[0].day).toBe(29)
  })
})

describe('nearBirthdays', () => {
  it('takes today to 7 days ahead from every group, nearest first', () => {
    const groups = [
      group('a', [
        member('in 7', { day: 6, month: 1 }),
        member('in 8', { day: 7, month: 1 }),
        member('none'),
      ]),
      group('b', [
        member('today', { day: 30, month: 12 }),
        member('yesterday', { day: 29, month: 12 }),
      ]),
    ]
    const near = nearBirthdays(groups, '2026-12-30')
    expect(near.map((n) => [n.group.id, n.member.name, n.days])).toEqual([
      ['b', 'today', 0],
      ['a', 'in 7', 7],
    ])
  })
})

it('formatDaysUntil words the day', () => {
  expect([0, 1, 2, 6].map(formatDaysUntil)).toEqual(['היום', 'מחר', 'בעוד יומיים', 'בעוד 6 ימים'])
})

describe('months', () => {
  it('move over the turn of the year both ways', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 })
  })

  it('are read from a date or a key, and from nothing else', () => {
    expect(parseMonth('2026-12-30')).toEqual({ year: 2026, month: 12 })
    expect(parseMonth(monthKey({ year: 2027, month: 3 }))).toEqual({ year: 2027, month: 3 })
    expect(['2026-13', 'x', '', null].map(parseMonth)).toEqual([null, null, null, null])
  })

  it('start under the right weekday', () => {
    expect(blanksBefore({ year: 2026, month: 12 })).toBe(2) // Tuesday
    expect(blanksBefore({ year: 2026, month: 11 })).toBe(0) // Sunday
  })
})
