import type { Group } from '../../../shared/types'
import type { PushBirthday } from '../../../services/birthdayPush'
import { daysUntil } from '../../groups/logic/birthdays'

/** The most birthdays the server takes from one phone. */
const MAX_BIRTHDAYS = 300

/** Every birthday on the phone, in the groups' order; over the limit, the nearest ones. Never a year, a habit or a note. */
export function birthdaysToSend(groups: Group[], today: string): PushBirthday[] {
  const all = groups.flatMap((group) =>
    group.members.flatMap(({ id, name, details }): PushBirthday[] => {
      const birthday = details?.birthday
      // One the server refuses would hold back all the others
      if (!birthday || !name) return []
      return [{ groupId: group.id, memberId: id, name, day: birthday.day, month: birthday.month }]
    }),
  )
  if (all.length <= MAX_BIRTHDAYS) return all
  return all.sort((a, b) => daysUntil(a, today) - daysUntil(b, today)).slice(0, MAX_BIRTHDAYS)
}
