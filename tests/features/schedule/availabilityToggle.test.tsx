/**
 * E2E tests for availability toggle in Step3_Order.
 * All tests use an in-memory localStorage mock; no real DOM storage is touched.
 */
import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import { upsertGroup, getGroups } from '@/features/groups/storage/groups'
import type { Group } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
      { id: 'm3', name: 'Charlie', availability: 'home' },
    ],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function renderWizard() {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={['/schedule/new/step1']}>
        <Routes>
          <Route path="/schedule/new/step1" element={<Step1_Stations />} />
          <Route path="/schedule/new/step2" element={<Step2_Time />} />
          <Route path="/schedule/new/step3" element={<Step3_Order />} />
          <Route path="/schedule/new/step4" element={<div>שלב 4</div>} />
        </Routes>
      </MemoryRouter>
    </WizardProvider>,
  )
}

async function navigateToStep3(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('הבא'))
  await user.click(screen.getByRole('button', { name: 'זמן קבוע לכל לוחם' }))
  await user.type(screen.getByPlaceholderText('למשל: 90'), '60')
  await user.click(screen.getByText('הבא'))
  expect(screen.getByText('סדר שומרים')).toBeTruthy()
}

// ─── Step3_Order availability toggle ──────────────────────────────────────────

describe('Step3_Order — availability toggle (Base → Home in station)', () => {
  it('toggling Base → Home in station list moves warrior to לא משובצים', async () => {
    const user = userEvent.setup()
    // Group with one station to ensure Alice is assigned
    upsertGroup(makeGroup({ members: [{ id: 'm1', name: 'Alice', availability: 'base' }] }))
    renderWizard()
    await navigateToStep3(user)

    // Alice should be in the station (not in unassigned)
    expect(screen.getByText('סדר שומרים')).toBeTruthy()
    expect(screen.getByText('Alice')).toBeTruthy()

    const homeButtons = screen.getAllByText('הביתה')
    expect(homeButtons.length).toBeGreaterThan(0)

    // The first 'הביתה' button is Alice's
    await user.click(homeButtons[0])

    // Alice should now be in לא משובצים with 'בית' status
    await waitFor(() => {
      expect(screen.getByText('בית')).toBeTruthy()
    })
  })

  it('does not modify the saved group in localStorage when toggling in station', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup({ members: [{ id: 'm1', name: 'Alice', availability: 'base' }] }))
    renderWizard()
    await navigateToStep3(user)

    const homeButtons = screen.getAllByText('הביתה')
    await user.click(homeButtons[0])

    // Group in localStorage should be unchanged
    const savedGroup = getGroups()[0]
    const alice = savedGroup.members.find((m) => m.name === 'Alice')
    expect(alice?.availability).toBe('base')
  })
})

describe('Step3_Order — availability toggle (Home → Base in לא משובצים)', () => {
  it('toggling Home → Base in לא משובצים keeps warrior in unassigned with updated status', async () => {
    const user = userEvent.setup()
    upsertGroup(
      makeGroup({
        members: [
          { id: 'm1', name: 'Alice', availability: 'base' },
          { id: 'm2', name: 'Bob', availability: 'home' },
        ],
      }),
    )
    renderWizard()
    await navigateToStep3(user)

    // Bob is home — appears in לא משובצים with 'בית' toggle
    expect(screen.getByText('Bob')).toBeTruthy()
    const homeButton = screen.getByText('בית')
    await user.click(homeButton)

    // Bob stays in לא משובצים but now shows 'בסיס'
    await waitFor(() => {
      expect(screen.getAllByText('בסיס').length).toBeGreaterThan(0)
    })
    // Bob should still be visible (not moved to a station)
    expect(screen.getByText('Bob')).toBeTruthy()
  })

  it('does not modify the saved group when toggling in לא משובצים', async () => {
    const user = userEvent.setup()
    upsertGroup(
      makeGroup({
        members: [
          { id: 'm1', name: 'Alice', availability: 'base' },
          { id: 'm2', name: 'Bob', availability: 'home' },
        ],
      }),
    )
    renderWizard()
    await navigateToStep3(user)

    const homeButton = screen.getByText('בית')
    await user.click(homeButton)

    const savedGroup = getGroups()[0]
    const bob = savedGroup.members.find((m) => m.name === 'Bob')
    expect(bob?.availability).toBe('home')
  })
})

describe('Step3_Order — availability toggle (Base → Home in לא משובצים)', () => {
  it('toggling Base → Home in לא משובצים keeps warrior in unassigned with home status', async () => {
    const user = userEvent.setup()
    // Alice is base and gets assigned to station. Move her to unassigned via toggle.
    upsertGroup(makeGroup({ members: [{ id: 'm1', name: 'Alice', availability: 'base' }] }))
    renderWizard()
    await navigateToStep3(user)

    // Toggle Alice to home (moves her to unassigned)
    const homeButtons = screen.getAllByText('הביתה')
    await user.click(homeButtons[0])

    // Now Alice is in unassigned with 'בית' status — she stays there
    await waitFor(() => {
      expect(screen.getByText('בית')).toBeTruthy()
    })
    expect(screen.getByText('Alice')).toBeTruthy()
  })
})
