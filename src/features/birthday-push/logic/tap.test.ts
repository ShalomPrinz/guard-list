import { afterEach, describe, expect, it } from 'vitest'
import { mayLoseWork, tappedPath } from './tap'

describe('tappedPath', () => {
  it('takes only a path from the worker', () => {
    expect(tappedPath({ type: 'openBirthday', url: '/group/g/message/m' })).toBe(
      '/group/g/message/m',
    )
    for (const url of ['//evil.example', 'https://evil.example', 5, undefined])
      expect(tappedPath({ type: 'openBirthday', url })).toBeNull()
    expect(tappedPath({ type: 'other', url: '/' })).toBeNull()
    expect(tappedPath(null)).toBeNull()
  })
})

describe('mayLoseWork', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it.each([
    ['/schedule/new/step3', true],
    ['/short-list/step1/g1', true],
    ['/schedule/s1/continue', true],
    ['/schedule/s1/unite/s2', true],
    ['/schedule/s1/unite-picker', false],
    ['/schedule/s1/result', false],
    ['/group/g1/edit', false],
    ['/', false],
  ])('%s: %s', (pathname, expected) => {
    expect(mayLoseWork(pathname)).toBe(expected)
  })

  it('counts an open sheet and an open text box, on any screen', () => {
    document.body.innerHTML = '<div role="dialog"></div>'
    expect(mayLoseWork('/')).toBe(true)
    document.body.innerHTML = '<textarea></textarea>'
    expect(mayLoseWork('/')).toBe(true)
  })
})
