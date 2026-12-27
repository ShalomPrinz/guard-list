import { afterEach, describe, it, expect } from 'vitest'
import { getTheme, saveTheme, showTheme } from './theme'
import { createLocalStorageMock } from '../shared/testing/localStorageMock'

describe('getTheme', () => {
  it('returns null when no theme is stored', () => {
    const store = createLocalStorageMock()
    expect(getTheme(store)).toBeNull()
  })

  it('returns "dark" when stored value is "dark"', () => {
    const store = createLocalStorageMock()
    store.setItem('theme', 'dark')
    expect(getTheme(store)).toBe('dark')
  })

  it('returns "light" when stored value is "light"', () => {
    const store = createLocalStorageMock()
    store.setItem('theme', 'light')
    expect(getTheme(store)).toBe('light')
  })

  it('returns null for an unrecognised value', () => {
    const store = createLocalStorageMock()
    store.setItem('theme', 'banana')
    expect(getTheme(store)).toBeNull()
  })
})

describe('saveTheme', () => {
  it('persists "dark" to storage', () => {
    const store = createLocalStorageMock()
    saveTheme('dark', store)
    expect(store.getItem('theme')).toBe('dark')
  })

  it('persists "light" to storage', () => {
    const store = createLocalStorageMock()
    saveTheme('light', store)
    expect(store.getItem('theme')).toBe('light')
  })

  it('overwrites a previous value', () => {
    const store = createLocalStorageMock()
    saveTheme('dark', store)
    saveTheme('light', store)
    expect(store.getItem('theme')).toBe('light')
  })
})

describe('showTheme', () => {
  afterEach(() => {
    document.head.innerHTML = ''
    document.documentElement.className = ''
  })

  it('turns the page and the status bar color together', () => {
    document.head.innerHTML = '<meta name="theme-color" content="" />'
    const bar = document.querySelector('meta')!

    showTheme('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(bar.content).toBe('#0f172a')

    showTheme('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(bar.content).toBe('#ffffff')
  })
})
