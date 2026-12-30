import { describe, expect, it } from 'vitest'
import type { BirthdayMessage, Group } from '../../../shared/types'
import {
  BIRTHDAY_MESSAGES_KEY,
  deleteBirthdayMessage,
  parseBirthdayMessages,
  saveBirthdayMessage,
} from './birthdayMessages'
import { deleteGroup, upsertGroup } from './groups'

const message: BirthdayMessage = { lines: [{ id: 'opening', kind: 'opening', wording: 1 }] }
const saved = () => parseBirthdayMessages(localStorage.getItem(BIRTHDAY_MESSAGES_KEY))
const group = (id: string, ...memberIds: string[]): Group => ({
  id,
  name: id,
  members: memberIds.map((m) => ({ id: m, name: m, availability: 'base' })),
  createdAt: '',
})

describe('birthday messages', () => {
  it('are saved and deleted per member', () => {
    saveBirthdayMessage('a', message)
    saveBirthdayMessage('b', message)
    deleteBirthdayMessage('a')
    expect(saved()).toEqual({ b: message })
  })

  it('go with the member and with the group', () => {
    upsertGroup(group('g1', 'a', 'b'))
    upsertGroup(group('g2', 'c'))
    for (const id of ['a', 'b', 'c']) saveBirthdayMessage(id, message)
    upsertGroup(group('g1', 'a'))
    expect(Object.keys(saved())).toEqual(['a', 'c'])
    deleteGroup('g2')
    expect(Object.keys(saved())).toEqual(['a'])
  })

  it('a broken value reads as none', () => expect(parseBirthdayMessages('{')).toEqual({}))
})
