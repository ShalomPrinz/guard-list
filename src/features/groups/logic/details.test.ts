import { describe, it, expect } from 'vitest'
import {
  addHabit,
  daysInMonth,
  findHabit,
  formatBirthday,
  readBirthday,
  toDetails,
  toDraft,
} from './details'

const read = (day: string, month: string, year = '') => readBirthday({ day, month, year }, 2026)

describe('readBirthday', () => {
  it('takes a day and a month alone, or with a year', () => {
    expect(read('30', '12')).toEqual({ birthday: { day: 30, month: 12 } })
    expect(read('30', '12', '2004')).toEqual({ birthday: { day: 30, month: 12, year: 2004 } })
  })

  it('is no birthday when nothing is filled in', () => {
    expect(read('', '')).toEqual({})
  })

  it('refuses a part of a date', () => {
    for (const parts of [read('30', ''), read('', '12'), read('', '', '2004')])
      expect(parts).toEqual({ error: 'צריך לבחור יום וחודש' })
  })

  it('refuses a year that can not be one of birth', () => {
    for (const year of ['20', '1899', '2027'])
      expect(read('1', '1', year)).toEqual({ error: 'שנת הלידה לא תקינה' })
  })

  it('takes February 29 without a year or in a leap year only', () => {
    expect(read('29', '2').birthday).toEqual({ day: 29, month: 2 })
    expect(read('29', '2', '2004').birthday).toEqual({ day: 29, month: 2, year: 2004 })
    expect(read('29', '2', '2003')).toEqual({ error: 'אין תאריך כזה בשנה הזו' })
  })
})

it('daysInMonth counts the longest February when no year is given', () => {
  expect([1, 2, 4, 12].map((m) => daysInMonth(m))).toEqual([31, 29, 30, 31])
  expect(daysInMonth(2, 2003)).toBe(28)
})

describe('habits', () => {
  it('adds a trimmed habit at the end, once', () => {
    expect(addHabit(['גיטרה'], '  קפה בכל שעה ')).toEqual(['גיטרה', 'קפה בכל שעה'])
    const habits = ['Coffee']
    expect(addHabit(habits, ' coffee ')).toBe(habits)
    expect(addHabit(habits, '   ')).toBe(habits)
    expect([findHabit(habits, 'COFFEE'), findHabit(habits, 'tea')]).toEqual([0, -1])
  })
})

describe('toDetails / toDraft', () => {
  it('keeps only what is filled in', () => {
    expect(toDetails(undefined, [], '  ')).toBeUndefined()
    expect(toDetails({ day: 1, month: 2 }, [], '')).toEqual({ birthday: { day: 1, month: 2 } })
    expect(toDetails(undefined, ['גיטרה'], ' עוגה ')).toEqual({ habits: ['גיטרה'], note: 'עוגה' })
  })

  it('opens as a form, empty for a member with no details', () => {
    expect(toDraft()).toEqual({ birthday: { day: '', month: '', year: '' }, habits: [], note: '' })
    expect(toDraft({ birthday: { day: 5, month: 1 }, note: 'עוגה' })).toEqual({
      birthday: { day: '5', month: '1', year: '' },
      habits: [],
      note: 'עוגה',
    })
  })
})

it('formatBirthday pads the day and month and shows the year only when known', () => {
  expect(formatBirthday({ day: 5, month: 1 })).toBe('05/01')
  expect(formatBirthday({ day: 30, month: 12, year: 2004 })).toBe('30/12/2004')
})
