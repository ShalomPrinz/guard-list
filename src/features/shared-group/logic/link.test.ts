import { expect, it } from 'vitest'
import { groupInvitation, groupLinkUrl, inviteFromHash, inviteFromText } from './link'

const INVITE = `${'aB3_-'.repeat(8)}xyz`
const url = groupLinkUrl('https://app.example', INVITE)

it('keeps the invite after the #, where only a whole one counts', () => {
  expect(url).toBe(`https://app.example/join-group#${INVITE}`)
  expect(inviteFromHash(new URL(url).hash)).toBe(INVITE)
  for (const hash of ['', '#', '#short', `#${INVITE}x`]) expect(inviteFromHash(hash)).toBeNull()
})

it('finds the invite in a link pasted alone or with its message, and in no other link', () => {
  for (const text of [url, `  ${url}\n`, groupInvitation('מחלקה 1', url), `${url}, תודה`]) {
    expect(inviteFromText(text)).toBe(INVITE)
  }
  const cut = url.slice(0, -1)
  for (const text of ['', 'שלום', INVITE, cut, `${url}x`, url.replace('join-group', 'join')]) {
    expect(inviteFromText(text)).toBeNull()
  }
})
