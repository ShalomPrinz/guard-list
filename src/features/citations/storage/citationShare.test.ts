import { describe, expect, it } from 'vitest'
import {
  clearLocalGroup,
  getLocalGroup,
  parseLocalGroup,
  removeOldSharingKeys,
  setLocalGroup,
} from './citationShare'

const group = { groupId: 'g1', members: ['dana', 'avi'], joinedAt: 1 }

describe('the old sharing group on the phone', () => {
  it('is saved, read and cleared', () => {
    expect(getLocalGroup()).toBeNull()
    setLocalGroup(group)
    expect(getLocalGroup()).toEqual(group)
    clearLocalGroup()
    expect(getLocalGroup()).toBeNull()
  })

  it('reads as none when what is saved is broken', () => {
    expect(parseLocalGroup('{')).toBeNull()
  })

  it('stays when its invitations and delete log are removed', () => {
    setLocalGroup(group)
    const leftovers = ['share:groupInvitation', 'share:outgoingInvitation', 'share:deleteLog']
    for (const key of leftovers) localStorage.setItem(key, '[]')
    removeOldSharingKeys()
    for (const key of leftovers) expect(localStorage.getItem(key)).toBeNull()
    expect(getLocalGroup()).toEqual(group)
  })
})
