import { kvBirthdayPush } from './cloudStorage'

/** The birthday notification calls (docs/API.md, "Birthday notifications"). Each throws KvUnreachableError with no answer. */

export interface PushBirthday {
  groupId: string
  memberId: string
  name: string
  day: number
  month: number
}

/** The server's key, which a subscription is tied to. */
export async function getPushKey(): Promise<string> {
  return (await kvBirthdayPush<{ publicKey: string }>('birthdayPushKey')).publicKey
}

/** Registers the phone, or replaces all it sent before. `keepalive` lets the call outlive the page. */
export async function savePushPhone(
  subscription: PushSubscriptionJSON,
  birthdays: PushBirthday[],
  keepalive: boolean,
): Promise<void> {
  await kvBirthdayPush('birthdayPushSave', { subscription, birthdays }, keepalive)
}

export async function removePushPhone(endpoint: string): Promise<void> {
  await kvBirthdayPush('birthdayPushRemove', { endpoint })
}
