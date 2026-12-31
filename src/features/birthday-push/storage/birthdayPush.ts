import type { BirthdayPush } from '../../../shared/types'
import { notifyStorageChange } from '../../../shared/store/store'

export const BIRTHDAY_PUSH_KEY = 'birthdayPush'

export function parseBirthdayPush(raw: string | null): BirthdayPush | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<BirthdayPush> | null
    return typeof parsed?.endpoint === 'string' ? (parsed as BirthdayPush) : null
  } catch {
    return null
  }
}

export function getBirthdayPush(storage: Storage = window.localStorage): BirthdayPush | null {
  return parseBirthdayPush(storage.getItem(BIRTHDAY_PUSH_KEY))
}

/** Null forgets it. */
export function saveBirthdayPush(
  push: BirthdayPush | null,
  storage: Storage = window.localStorage,
): void {
  if (push) storage.setItem(BIRTHDAY_PUSH_KEY, JSON.stringify(push))
  else storage.removeItem(BIRTHDAY_PUSH_KEY)
  notifyStorageChange()
}
