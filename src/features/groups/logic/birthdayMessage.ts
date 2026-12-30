import type { Birthday, BirthdayMessage, Group, Member, MessageLine } from '../../../shared/types'
import { SENTENCES, type SentenceFacts } from './birthdaySentences'

/** The sentences between the opening and the closing that a new message starts with. */
const MIDDLE_LINES = 2
const DAYS_LATE = 30

// A first word that is only a part of the name, as in "בן דוד", or a title, as in 'סמ"ר כהן'.
const NAME_PARTS = ['בן', 'בר', 'בת', 'אבו', 'אל']
const NOT_A_NAME = /["״.]|['׳]$/

/** The name to call someone by: the first word, or all of it when the first can't stand alone. */
export function firstName(name: string): string {
  const full = name.trim()
  const first = full.split(/\s+/)[0]
  return first.length < 2 || NAME_PARTS.includes(first) || NOT_A_NAME.test(first) ? full : first
}

/** "יום הולדת לדניאל", with a hyphen before a name that isn't in Hebrew. */
export function messageTitle(name: string): string {
  const short = firstName(name)
  return `יום הולדת ל${/^[א-ת]/.test(short) ? '' : '-'}${short}`
}

/** The year of the birthday a message written today is for: the next one, or one just missed. */
export function birthdayYear({ day, month }: Birthday, today: Date): number {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - DAYS_LATE)
  const year = from.getFullYear()
  return new Date(year, month - 1, day) < from ? year + 1 : year
}

const yearFor = (member: Member, today: Date) =>
  member.details?.birthday && birthdayYear(member.details.birthday, today)

/** Where a person's message starts in each list of wordings, so that no two people's look the same. */
function startAt(member: Member, year = 0): number {
  return [...member.id].reduce((sum, c) => sum + c.charCodeAt(0), year)
}

const wrap = (n: number, kind: MessageLine['kind']) => n % SENTENCES[kind].length

/** The first wording from `from` on that no other line of its kind shows. */
function freeWording(lines: MessageLine[], kind: MessageLine['kind'], from: number): number {
  const used = lines.filter((l) => l.kind === kind && !l.showsOwn).map((l) => l.wording)
  const all = SENTENCES[kind].map((_, i) => wrap(from + i, kind))
  return all.find((w) => !used.includes(w)) ?? all[0]
}

/** The ready message: an opening, up to two of the habits or general sentences, and a closing. */
export function readyMessage(member: Member, today: Date): BirthdayMessage {
  const year = yearFor(member, today)
  const start = startAt(member, year)
  const habits = member.details?.habits ?? []
  const middle = Array.from({ length: MIDDLE_LINES }, (_, i): MessageLine => {
    const habit = habits[i]
    const kind = habit ? 'habit' : 'general'
    return { id: `middle-${i}`, kind, ...(habit && { habit }), wording: wrap(start + i, kind) }
  })
  return {
    ...(year && { year }),
    lines: [
      { id: 'opening', kind: 'opening', wording: wrap(start, 'opening') },
      ...middle,
      { id: 'closing', kind: 'closing', wording: wrap(start, 'closing') },
    ],
  }
}

/**
 * The message as it was changed before, or undefined when that was for another year's birthday. A
 * ready sentence about a habit that was since removed or reworded goes; one typed by hand stays.
 */
export function changedMessage(
  saved: BirthdayMessage | undefined,
  member: Member,
  today: Date,
): BirthdayMessage | undefined {
  const year = yearFor(member, today)
  if (!saved || (saved.year && year && saved.year !== year)) return undefined
  const habits = member.details?.habits ?? []
  const lines = saved.lines.filter(
    (l) => l.kind !== 'habit' || l.showsOwn || habits.includes(l.habit!),
  )
  return { ...saved, ...(year && { year }), lines }
}

/** One line as it will be sent. */
export function lineText(line: MessageLine, member: Member, group: Group, today: Date): string {
  if (line.showsOwn) return line.own ?? ''
  const { birthday } = member.details ?? {}
  const age = birthday?.year ? birthdayYear(birthday, today) - birthday.year : 0
  const habit = line.habit ?? ''
  const facts: SentenceFacts = {
    name: firstName(member.name),
    group: group.name.trim(),
    // The sentence brings its own punctuation
    habit: habit.replace(/[\s.,;:!?…]+$/, '') || habit,
    ...(age > 0 && { age }),
  }
  const wordings = SENTENCES[line.kind]
  return (wordings[line.wording] ?? wordings[0])(facts)
}

/** The whole text: an empty line after the opening and before the closing. */
export function messageText(
  { lines }: BirthdayMessage,
  member: Member,
  group: Group,
  today: Date,
): string {
  const block = (kinds: MessageLine['kind'][]) =>
    lines
      .filter((l) => kinds.includes(l.kind))
      .map((l) => lineText(l, member, group, today).trim())
      .filter(Boolean)
      .join('\n')
  return [block(['opening']), block(['habit', 'general']), block(['closing'])]
    .filter(Boolean)
    .join('\n\n')
}

const mapLine = (
  message: BirthdayMessage,
  id: string,
  change: (line: MessageLine) => MessageLine,
): BirthdayMessage => ({
  ...message,
  lines: message.lines.map((l) => (l.id === id ? change(l) : l)),
})

/** Shows a line's next wording. Text typed by hand takes its turn after the last one, so it is never lost. */
export function switchWording(message: BirthdayMessage, id: string): BirthdayMessage {
  const others = message.lines.filter((l) => l.id !== id)
  return mapLine(message, id, (line) => {
    const from = line.showsOwn ? line.wording : line.wording + 1
    const wording = freeWording(others, line.kind, from)
    const wentRound = !line.showsOwn && wording <= line.wording
    return { ...line, wording, showsOwn: wentRound && !!line.own?.trim() }
  })
}

export function editLine(message: BirthdayMessage, id: string, own: string): BirthdayMessage {
  return mapLine(message, id, (line) => ({ ...line, own, showsOwn: true }))
}

/** What a middle line says, for knowing what was already used. */
const topic = (line: Pick<MessageLine, 'habit' | 'wording'>) => line.habit ?? line.wording

export function removeLine(message: BirthdayMessage, id: string): BirthdayMessage {
  const line = message.lines.find((l) => l.id === id)
  const removed = [...(message.removed ?? []), ...(line ? [topic(line)] : [])]
  return { ...message, lines: message.lines.filter((l) => l.id !== id), removed }
}

/** Adds the next habit not in the message, then general sentences; what was taken out comes last. */
export function addLine(
  message: BirthdayMessage,
  member: Member,
  id: string,
): BirthdayMessage | null {
  const { lines, removed = [], year } = message
  const start = startAt(member, year)
  const unusedHabits = (member.details?.habits ?? [])
    .filter((habit) => !lines.some((l) => l.habit === habit))
    .map((habit): MessageLine => {
      return { id, kind: 'habit', habit, wording: freeWording(lines, 'habit', start) }
    })
  const unusedGeneral = SENTENCES.general
    .map((_, i): MessageLine => ({ id, kind: 'general', wording: wrap(start + i, 'general') }))
    .filter(({ wording }) => !lines.some((l) => l.kind === 'general' && l.wording === wording))
  const unused = [...unusedHabits, ...unusedGeneral]
  const line = unused.find((l) => !removed.includes(topic(l))) ?? unused[0]
  if (!line) return null
  const closing = lines.findIndex((l) => l.kind === 'closing')
  const at = closing < 0 ? lines.length : closing
  return { ...message, lines: [...lines.slice(0, at), line, ...lines.slice(at)] }
}
