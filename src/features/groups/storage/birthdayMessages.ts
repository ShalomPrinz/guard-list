import type { BirthdayMessage, Group } from '../../../shared/types'
import { notifyStorageChange } from '../../../shared/store/store'

export const BIRTHDAY_MESSAGES_KEY = 'birthdayMessages'

/** The messages changed by hand, by member id; a member whose message is still the ready one has none. */
type BirthdayMessages = Record<string, BirthdayMessage>

export function parseBirthdayMessages(raw: string | null): BirthdayMessages {
  if (!raw) return {}
  try {
    return JSON.parse(raw) as BirthdayMessages
  } catch {
    return {}
  }
}

const read = (storage: Storage) => parseBirthdayMessages(storage.getItem(BIRTHDAY_MESSAGES_KEY))

function write(messages: BirthdayMessages, storage: Storage): void {
  storage.setItem(BIRTHDAY_MESSAGES_KEY, JSON.stringify(messages))
  notifyStorageChange()
}

export function saveBirthdayMessage(
  memberId: string,
  message: BirthdayMessage,
  storage: Storage = window.localStorage,
): void {
  write({ ...read(storage), [memberId]: message }, storage)
}

/** Back to the ready message. */
export function deleteBirthdayMessage(
  memberId: string,
  storage: Storage = window.localStorage,
): void {
  const { [memberId]: _deleted, ...rest } = read(storage)
  write(rest, storage)
}

/** Drops the messages of people who are no longer in any group. */
export function keepMessagesOf(groups: Group[], storage: Storage = window.localStorage): void {
  const messages = read(storage)
  const ids = new Set(groups.flatMap((g) => g.members.map((m) => m.id)))
  const kept = Object.entries(messages).filter(([id]) => ids.has(id))
  if (kept.length < Object.keys(messages).length) write(Object.fromEntries(kept), storage)
}
