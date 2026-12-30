import { describe, expect, it } from 'vitest'
import type { BirthdayMessage, Group, Member, MemberDetails } from '../../../shared/types'
import {
  addLine,
  birthdayYear,
  changedMessage,
  editLine,
  firstName,
  lineText,
  messageText,
  messageTitle,
  readyMessage,
  removeLine,
  switchWording,
} from './birthdayMessage'
import { SENTENCES } from './birthdaySentences'

const TODAY = new Date(2026, 11, 30)

const person = (details?: MemberDetails, name = 'דניאל אזולאי'): Member => ({
  id: 'm1',
  name,
  availability: 'base',
  role: 'warrior',
  ...(details && { details }),
})
const groupOf = (member: Member): Group => ({
  id: 'g1',
  name: 'מחלקה 1',
  members: [member],
  createdAt: '2026-01-01T10:00:00.000Z',
})
const textOf = (message: BirthdayMessage, member: Member) =>
  messageText(message, member, groupOf(member), TODAY)
const kinds = (message: BirthdayMessage) => message.lines.map((l) => l.kind)

/** The first line in every one of its wordings. */
function openings(member: Member): string[] {
  let message = readyMessage(member, TODAY)
  return SENTENCES.opening.map(() => {
    message = switchWording(message, 'opening')
    return lineText(message.lines[0], member, groupOf(member), TODAY)
  })
}

describe('firstName', () => {
  it.each([
    ['דניאל אזולאי', 'דניאל'],
    [' דניאל ', 'דניאל'],
    ["ג'וני כהן", "ג'וני"],
    ['בן דוד', 'בן דוד'],
    ['ד. כהן', 'ד. כהן'],
    ["ד' כהן", "ד' כהן"],
    ['סמ״ר כהן', 'סמ״ר כהן'],
  ])('%s is called %s', (name, short) => expect(firstName(name)).toBe(short))
})

it('messageTitle puts a hyphen before a name that is not in Hebrew', () => {
  expect(messageTitle('דניאל אזולאי')).toBe('יום הולדת לדניאל')
  expect(messageTitle('Alice')).toBe('יום הולדת ל-Alice')
})

describe('birthdayYear', () => {
  it.each([
    [{ day: 30, month: 12 }, 2026],
    [{ day: 5, month: 1 }, 2027],
    [{ day: 1, month: 12 }, 2026],
    [{ day: 20, month: 11 }, 2027],
  ])('%o, on Dec 30 2026, is for %i', (birthday, year) =>
    expect(birthdayYear(birthday, TODAY)).toBe(year),
  )

  it("counts a birthday missed just before the new year as last year's", () => {
    expect(birthdayYear({ day: 28, month: 12 }, new Date(2027, 0, 3))).toBe(2026)
  })
})

describe('the ready wordings', () => {
  const all = Object.values(SENTENCES).flatMap((list) =>
    list.map((s) => s({ name: 'דניאל', group: 'מחלקה 1', habit: 'גיטרה', age: 22 })),
  )

  it('are all different, at least two of a kind, and tell no gender', () => {
    expect(new Set(all).size).toBe(all.length)
    for (const list of Object.values(SENTENCES)) expect(list.length).toBeGreaterThan(1)
    for (const text of all) expect(text).not.toMatch(/עליך|עלייך|אליך|אלייך|בלעדיך|אתה|(^| )את /)
  })

  it('keep a habit apart from the words around it', () => {
    for (const sentence of SENTENCES.habit)
      expect(sentence({ name: '', group: '', habit: 'גיטרה' })).toMatch(
        /(: |[\p{Emoji}?] )גיטרה[.?]/u,
      )
  })
})

describe('readyMessage', () => {
  it.each([
    [undefined, ['general', 'general']],
    [['גיטרה'], ['habit', 'general']],
    [
      ['גיטרה', 'קפה'],
      ['habit', 'habit'],
    ],
    [
      ['גיטרה', 'קפה', 'איחורים', 'שקשוקה'],
      ['habit', 'habit'],
    ],
  ])('with the habits %o has %o in the middle', (habits, middle) => {
    const message = readyMessage(person(habits && { habits }), TODAY)
    expect(kinds(message)).toEqual(['opening', ...middle, 'closing'])
  })

  it('says the age only when the year is known', () => {
    for (const text of openings(person({ birthday: { day: 30, month: 12, year: 2004 } })))
      expect(text).toContain('22')
    for (const details of [
      undefined,
      { birthday: { day: 30, month: 12 } },
      { birthday: { day: 30, month: 12, year: 2026 } },
    ])
      for (const text of openings(person(details))) expect(text).not.toMatch(/\d|undefined/)
  })

  it('never holds the note, and closes a habit with one punctuation mark', () => {
    const member = person({ habits: ['תמיד מאחר!', '...'], note: 'עוגת גבינה' })
    let message = readyMessage(member, TODAY)
    for (let i = 0; i < SENTENCES.habit.length; i++) {
      const text = textOf(message, member)
      expect(text).toMatch(/תמיד מאחר[.?]/)
      expect(text).not.toContain('עוגת גבינה')
      message = switchWording(message, 'middle-0')
    }
  })

  it('works for a group with no name', () => {
    const member = person()
    let message = readyMessage(member, TODAY)
    for (let i = 0; i < SENTENCES.closing.length; i++) {
      const text = lineText(message.lines[3], member, { ...groupOf(member), name: ' ' }, TODAY)
      expect(text).toBe(text.trim())
      expect(text).not.toMatch(/, \p{Emoji}/u)
      message = switchWording(message, 'closing')
    }
  })
})

it('messageText leaves an empty line after the opening and before the closing', () => {
  const member = person({ habits: ['גיטרה', 'קפה'] })
  let message = readyMessage(member, TODAY)
  ;['א', 'ב', 'ג', 'ד'].forEach((text, i) => {
    message = editLine(message, message.lines[i].id, text)
  })
  expect(textOf(message, member)).toBe('א\n\nב\nג\n\nד')
  expect(textOf(removeLine(message, 'opening'), member)).toBe('ב\nג\n\nד')
  expect(textOf(editLine(message, 'middle-0', ' '), member)).toBe('א\n\nג\n\nד')
})

describe('switchWording', () => {
  it('goes through every wording, never one that another line shows', () => {
    const member = person({ habits: ['גיטרה', 'קפה'] })
    let message = readyMessage(member, TODAY)
    const seen = new Set<number>()
    for (let i = 0; i < SENTENCES.habit.length - 1; i++) {
      message = switchWording(message, 'middle-0')
      expect(message.lines[1].wording).not.toBe(message.lines[2].wording)
      seen.add(message.lines[1].wording)
    }
    expect(seen.size).toBe(SENTENCES.habit.length - 1)
  })

  it('comes back to what was typed by hand', () => {
    const member = person()
    const typed = editLine(readyMessage(member, TODAY), 'closing', 'נשיקות')
    let message = typed
    const texts: string[] = []
    for (let i = 0; i <= SENTENCES.closing.length; i++) {
      message = switchWording(message, 'closing')
      texts.push(lineText(message.lines[3], member, groupOf(member), TODAY))
    }
    expect(texts[0]).toBe(
      lineText(readyMessage(member, TODAY).lines[3], member, groupOf(member), TODAY),
    )
    expect(texts).toContain('נשיקות')
    for (let i = 1; i < texts.length; i++) expect(texts[i]).not.toBe(texts[i - 1])
  })
})

describe('addLine', () => {
  const habits = ['גיטרה', 'קפה', 'איחורים']

  it('adds the habits left, then general sentences, above the closing, until none is left', () => {
    const member = person({ habits })
    let message = readyMessage(member, TODAY)
    const added: BirthdayMessage['lines'] = []
    for (let next = addLine(message, member, '0'); next;) {
      message = next
      added.push(message.lines[message.lines.length - 2])
      next = addLine(message, member, String(added.length))
    }
    expect(added[0].habit).toBe('איחורים')
    expect(new Set(added.slice(1).map((l) => l.wording)).size).toBe(SENTENCES.general.length)
    expect(message.lines[message.lines.length - 1].kind).toBe('closing')
    expect(new Set(textOf(message, member).split('\n').filter(Boolean)).size).toBeGreaterThan(9)
  })

  it('offers what was taken out only after everything else', () => {
    const member = person({ habits: ['גיטרה'] })
    let message = removeLine(readyMessage(member, TODAY), 'middle-0')
    for (let i = 1; i < SENTENCES.general.length; i++) {
      message = addLine(message, member, `new-${i}`)!
      expect(message.lines.some((l) => l.habit)).toBe(false)
    }
    expect(addLine(message, member, 'last')!.lines.some((l) => l.habit === 'גיטרה')).toBe(true)
  })

  it('adds at the end when the closing was taken out', () => {
    const member = person({ habits })
    const message = addLine(removeLine(readyMessage(member, TODAY), 'closing'), member, 'new')!
    expect(message.lines[message.lines.length - 1].id).toBe('new')
  })
})

describe('changedMessage', () => {
  const birthday = { day: 30, month: 12, year: 2004 }
  const member = person({ birthday, habits: ['גיטרה', 'קפה'] })
  const saved = switchWording(readyMessage(member, TODAY), 'closing')

  it('keeps the change for this birthday and drops it for the next one', () => {
    expect(changedMessage(saved, member, TODAY)).toEqual(saved)
    expect(changedMessage(saved, member, new Date(2027, 10, 30))).toBeUndefined()
    expect(changedMessage(undefined, member, TODAY)).toBeUndefined()
  })

  it('stays, now with the age, when the date is filled in later', () => {
    const undated = person({ habits: ['גיטרה', 'קפה'] })
    const early = switchWording(readyMessage(undated, TODAY), 'closing')
    const later = changedMessage(early, member, TODAY)!
    expect(later.year).toBe(2026)
    expect(textOf(later, member)).toContain('22')
  })

  it('drops a ready sentence about a habit that is gone, not a typed one', () => {
    const typed = editLine(saved, 'middle-1', 'הקפה שלך')
    const lines = changedMessage(typed, person({ birthday, habits: [] }), TODAY)!.lines
    expect(lines.map((l) => l.id)).toEqual(['opening', 'middle-1', 'closing'])
  })
})
