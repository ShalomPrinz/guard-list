import { backupTheme } from './backup'

const THEME_KEY = 'theme'

/** The `surface` token per theme, so the phone's status bar continues the header. index.html repeats them. */
const STATUS_BAR = { dark: '#0f172a', light: '#ffffff' }

export function getTheme(storage: Storage = window.localStorage): 'dark' | 'light' | null {
  const val = storage.getItem(THEME_KEY)
  if (val === 'dark' || val === 'light') return val
  return null
}

export function saveTheme(theme: 'dark' | 'light', storage: Storage = window.localStorage): void {
  storage.setItem(THEME_KEY, theme)
  void backupTheme(theme)
}

/** Puts the theme on the page and on the phone's status bar. */
export function showTheme(theme: 'dark' | 'light'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', STATUS_BAR[theme])
}
