/**
 * The Header theme toggle backs the choice up to KV, so a restore on another device gets it.
 */
import { it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Header from '@/app/Header'
import { queuedKeys } from '@/services/backupQueue'

beforeEach(() => {
  document.documentElement.classList.add('dark')
  localStorage.setItem('username', 'dana')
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
  expect(queuedKeys()).toEqual(['prefs:global'])
})
