/**
 * E2E tests for Step4_Review — schedule preview, editing, and creation.
 * Navigates through Steps 1–3 first to establish wizard session state.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import Step4_Review from '@/features/schedule/screens/Step4_Review'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import { createLocalStorageMock } from '@/shared/testing/localStorageMock'
import { upsertGroup } from '@/features/groups/storage/groups'
import { getSchedules } from '@/features/schedule/storage/schedules'
import { formatDate } from '@/shared/logic/formatting'
import { addDaysToDate } from '@/features/schedule/logic/generateSchedule'
import type { Group } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
      { id: 'm3', name: 'Charlie', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
    ...overrides,
  }
}

function renderApp() {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={['/schedule/new/step1']}>
        <Routes>
          <Route path="/schedule/new/step1" element={<Step1_Stations />} />
          <Route path="/schedule/new/step2" element={<Step2_Time />} />
          <Route path="/schedule/new/step3" element={<Step3_Order />} />
          <Route path="/schedule/new/step4" element={<Step4_Review />} />
          <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
        </Routes>
      </MemoryRouter>
    </WizardProvider>,
  )
}

async function navigateToStep4(user: ReturnType<typeof userEvent.setup>) {
  // Step 1 → 2
  await user.click(screen.getByText('הבא →'))
  // Step 2 → 3: select fixed-duration mode, enter duration
  await user.click(screen.getByRole('button', { name: 'זמן קבוע לכל לוחם' }))
  await user.type(screen.getByPlaceholderText('למשל: 90'), '60')
  await user.click(screen.getByText('הבא →'))
  // Step 3 → 4
  await user.click(screen.getByText('הבא →'))
  expect(screen.getByText('סקירה ועריכה')).toBeTruthy()
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  vi.stubGlobal('localStorage', createLocalStorageMock())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Step4_Review — schedule preview', () => {
  it('shows computed start time for first participant (20:00)', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    // First participant starts at 20:00 (default start time)
    expect(screen.getByText(/20:00/)).toBeTruthy()
  })

  it('shows all participant names in the review', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByText('Bob')).toBeTruthy()
    expect(screen.getByText('Charlie')).toBeTruthy()
  })

  it('shows step 4 of 4 indicator', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    expect(screen.getByText('שלב 4 מתוך 4')).toBeTruthy()
  })
})

describe('Step4_Review — add participant', () => {
  it('adds a new participant to the station', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    const addInput = screen.getByPlaceholderText('הוסף משתתף...')
    await user.type(addInput, 'Dana')
    await user.click(screen.getByText('+'))

    await waitFor(() => {
      expect(screen.getByText('Dana')).toBeTruthy()
    })
  })
})

describe('Step4_Review — schedule creation', () => {
  it('creates a schedule and saves it to localStorage', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    await user.click(screen.getByText('צור לוח שמירה ✓'))

    await waitFor(() => {
      const schedules = getSchedules()
      expect(schedules).toHaveLength(1)
    })
  })

  it('navigates to result screen after creating schedule', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    await user.click(screen.getByText('צור לוח שמירה ✓'))

    await waitFor(() => {
      // Result screen shows the lock emoji and schedule name
      expect(screen.getByRole('button', { name: /🔒/ })).toBeTruthy()
    })
  })
})

describe('Step4_Review — back button ordering persistence', () => {
  it('saves current participant ordering to session when clicking back', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    // Confirm Step4 is shown with all participants
    expect(screen.getByText('סקירה ועריכה')).toBeTruthy()
    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByText('Bob')).toBeTruthy()
    expect(screen.getByText('Charlie')).toBeTruthy()

    // Click back button — should navigate to Step3 and persist ordering
    await user.click(screen.getByText('← חזרה'))

    // Step3 should now be shown
    await waitFor(() => {
      expect(screen.getByText('סדר שומרים')).toBeTruthy()
    })

    // Navigate forward again to Step4 — participants should still be present
    await user.click(screen.getByText('הבא →'))

    await waitFor(() => {
      expect(screen.getByText('סקירה ועריכה')).toBeTruthy()
      expect(screen.getByText('Alice')).toBeTruthy()
      expect(screen.getByText('Bob')).toBeTruthy()
      expect(screen.getByText('Charlie')).toBeTruthy()
    })
  })
})

describe('Step4_Review — timing config modal', () => {
  it('shows a gear button for each station', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    // Each station should have a gear button for timing config
    const gearButtons = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })
    expect(gearButtons.length).toBeGreaterThanOrEqual(1)
  })

  it('opens timing modal when gear button is clicked', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)

    expect(screen.getByText(/הגדרות תזמון —/)).toBeTruthy()
    expect(screen.getByText('שעת התחלה:')).toBeTruthy()
    expect(screen.getByText('שעת סיום:')).toBeTruthy()
    expect(screen.getByText('עיגול משמרת:')).toBeTruthy()
  })

  it('closes timing modal on ביטול', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)

    const cancelButton = screen.getByRole('button', { name: 'ביטול' })
    await user.click(cancelButton)

    expect(screen.queryByText(/הגדרות תזמון —/)).toBeNull()
  })

  it('does not show date labels when schedule stays on the same day', async () => {
    // Default start 20:00, 3 participants × 60 min → ends at 23:00 (same day)
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)

    const today = new Date().toISOString().split('T')[0]
    expect(screen.queryByText(formatDate(today))).toBeNull()
  })

  it('shows date labels next to both time pickers when schedule crosses midnight', async () => {
    // Start 23:00, 3 participants × 60 min → participants at 23:00, 00:00, 01:00 (crosses midnight)
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()

    // Step 1 → 2
    await user.click(screen.getByText('הבא →'))
    // Step 2: fixed duration 60 min, change start time to 23:00
    await user.click(screen.getByRole('button', { name: 'זמן קבוע לכל לוחם' }))
    await user.type(screen.getByPlaceholderText('למשל: 90'), '60')
    const hoursInput = screen.getAllByLabelText('שעות')[0]
    await user.clear(hoursInput)
    await user.type(hoursInput, '23')
    await user.click(screen.getByText('הבא →'))
    // Step 3 → 4
    await user.click(screen.getByText('הבא →'))

    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)

    const today = new Date().toISOString().split('T')[0]
    const tomorrow = addDaysToDate(today, 1)
    expect(screen.getByText(formatDate(today))).toBeTruthy()
    expect(screen.getByText(formatDate(tomorrow))).toBeTruthy()
  })

  it('persists per-station start time after editing in constant duration mode', async () => {
    // Test: set constant duration mode (60 min), change start time, verify it persists through back/forward
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    // Confirm initial state: participants start at 20:00
    expect(screen.getByText(/20:00/)).toBeTruthy()

    // Open timing modal and change start time to 22:00
    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)
    await waitFor(() => expect(screen.getByText(/הגדרות תזמון —/)).toBeTruthy())

    // Change start time from 20:00 to 22:00
    const timeInputs = screen.getAllByRole('textbox', { name: 'שעות' })
    const startHourInput = timeInputs[0]
    await user.clear(startHourInput)
    await user.type(startHourInput, '22')

    // Save the timing config
    await user.click(screen.getByRole('button', { name: 'שמור' }))

    // Verify the start time changed to 22:00
    await waitFor(() => {
      expect(screen.getByText(/22:00/)).toBeTruthy()
    })

    // Navigate back to Step3
    await user.click(screen.getByText('← חזרה'))
    await waitFor(() => expect(screen.getByText('סדר שומרים')).toBeTruthy())

    // Navigate forward to Step4 again
    await user.click(screen.getByText('הבא →'))
    await waitFor(() => expect(screen.getByText('סקירה ועריכה')).toBeTruthy())

    // Verify the start time is still 22:00 (persisted through navigation)
    expect(screen.getByText(/22:00/)).toBeTruthy()
  })

  it('persists per-station start time to wizard context when creating schedule', async () => {
    // Test: verify that the start time set in the modal is included in the created schedule
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    // Open timing modal and change start time to 21:00
    const gearButton = screen.getAllByRole('button', { name: /הגדרות תזמון עמדה/i })[0]
    await user.click(gearButton)
    await waitFor(() => expect(screen.getByText(/הגדרות תזמון —/)).toBeTruthy())

    const timeInputs = screen.getAllByRole('textbox', { name: 'שעות' })
    const startHourInput = timeInputs[0]
    await user.clear(startHourInput)
    await user.type(startHourInput, '21')

    await user.click(screen.getByRole('button', { name: 'שמור' }))

    // Verify the UI shows 21:00
    await waitFor(() => {
      expect(screen.getByText(/21:00/)).toBeTruthy()
    })

    // Create the schedule
    await user.click(screen.getByText('צור לוח שמירה ✓'))

    // Verify the schedule was created and saved with the custom start time
    await waitFor(() => {
      const schedules = getSchedules()
      expect(schedules).toHaveLength(1)
      const schedule = schedules[0]
      // First participant in the station should start at 21:00
      const firstParticipant = schedule?.stations[0]?.participants[0]
      expect(firstParticipant?.startTime).toBe('21:00')
    })
  })
})
