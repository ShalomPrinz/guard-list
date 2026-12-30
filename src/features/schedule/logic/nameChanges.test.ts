import { expect, it } from 'vitest'
import type { Member } from '../../../shared/types'
import { followNames, nameChanges } from './nameChanges'

const member = (id: string, name: string): Member => ({ id, name, availability: 'base' })

it('tells a new name from a removal, and leaves the others alone', () => {
  const before = [member('1', 'אבי'), member('2', 'בני'), member('3', 'גדי')]
  const changes = nameChanges(before, [
    member('2', 'בנימין'),
    member('3', 'גדי'),
    member('4', 'דן'),
  ])
  expect([...changes]).toEqual([
    ['אבי', null],
    ['בני', 'בנימין'],
  ])
  const board = [
    { name: 'בני', id: 'x' },
    { name: 'אבי', id: 'y' },
    { name: 'אורח', id: 'z' },
  ]
  expect(followNames(board, changes)).toEqual([
    { name: 'בנימין', id: 'x' },
    { name: 'אורח', id: 'z' },
  ])
})

it('is not a removal when the same name was added again', () => {
  expect(nameChanges([member('1', 'אבי')], [member('9', 'אבי')]).size).toBe(0)
})
