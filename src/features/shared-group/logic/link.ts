const INVITE_RE = /^[A-Za-z0-9_-]{43}$/
const LINK_RE = /\/join-group#([A-Za-z0-9_-]+)/

export const joinGroupPath = (invite: string) => `/join-group#${invite}`

/** The invite sits after the `#`, which browsers never send, so it stays out of server logs. */
export function groupLinkUrl(origin: string, invite: string): string {
  return origin + joinGroupPath(invite)
}

export function inviteFromHash(hash: string): string | null {
  const invite = hash.replace(/^#/, '')
  return INVITE_RE.test(invite) ? invite : null
}

/** The invite of a link pasted alone or with the whole message around it. */
export function inviteFromText(text: string): string | null {
  return inviteFromHash(LINK_RE.exec(text)?.[1] ?? '')
}

/** The WhatsApp message around a link, which says nothing about itself. */
export function groupInvitation(groupName: string, url: string): string {
  return `הצטרף לקבוצה "${groupName}". הקישור אישי ומתאים לאדם אחד:\n${url}`
}
