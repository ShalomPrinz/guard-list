/**
 * The Header theme toggle backs the choice up to KV, so a restore on another device gets it.
 */
import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Header from '@/app/Header'
import * as cloudStorage from '@/services/cloudStorage'

vi.mock('@/services/cloudStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/cloudStorage')>()
  return { ...actual, kvSet: vi.fn().mockResolvedValue(undefined) }
})

beforeEach(() => {
  document.documentElement.classList.add('dark')
  vi.mocked(cloudStorage.kvSet).mockClear()
})

afterEach(() => {
  document.documentElement.classList.remove('dark')
})

it('toggling the theme saves it locally and to the prefs:global backup', async () => {
  const user = userEvent.setup()
  render(
    <WizardProvider>
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    </WizardProvider>,
  )

  await user.click(screen.getByLabelText('עבור למצב בהיר'))

  expect(localStorage.getItem('theme')).toBe('light')
  expect(cloudStorage.kvSet).toHaveBeenCalledWith('prefs:global', { theme: 'light' })
})
