/**
 * E2E tests for scroll-to-top, post-create editing, and swap recalculation:
 *
 * 1. Post-create state preservation — participant names survive the
 *    ResultScreen → Step4 back navigation.
 * 2. Re-save idempotency — clicking "Create Schedule" a second time
 *    (after back navigation) overwrites the existing schedule rather
 *    than inserting a duplicate.
 * 3. Statistics follow the edit instead of keeping the first save's shifts.
 * 4. Editing a list opens that list, never one left over in the wizard.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import HomeScreen from '@/app/HomeScreen'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import Step4_Review from '@/features/schedule/screens/Step4_Review'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import { upsertGroup } from '@/features/groups/storage/groups'
import { getSchedules, upsertSchedule } from '@/features/schedule/storage/schedules'
import { getStatistics } from '@/features/statistics/storage/statistics'
import type { Group, Schedule } from '@/shared/types'

// ─── Group factories ──────────────────────────────────────────────────────────

function makeGroup3(): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
      { id: 'm3', name: 'Charlie', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
  }
}

function makeSavedSchedule(): Schedule {
  return {
    id: 'saved',
    name: 'רשימה קודמת',
    groupId: 'g1',
    createdAt: '2026-01-15T18:00:00.000Z',
    date: '2026-01-15',
    stations: [
      {
        stationConfigId: 'st1',
        stationName: 'ש.ג',
        stationType: 'time-based',
        participants: [
          {
            name: 'Dana',
            startTime: '22:00',
            endTime: '23:00',
            date: '2026-01-15',
            durationMinutes: 60,
          },
        ],
      },
    ],
    unevenDistributionMode: 'equal-duration',
  }
}

// ─── App renderer ─────────────────────────────────────────────────────────────

/** Stands in for the phone's back button, which leaves the wizard session in place. */
function PhoneBack() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>phone back</button>
}

function renderApp(initialEntries = ['/schedule/new/step1']) {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <PhoneBack />
        <Routes>
          <Route path="/" element={<HomeScreen />} />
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

// ─── Wizard navigation helpers ────────────────────────────────────────────────

/** Navigate through all 4 steps of a single-station wizard (3 members, 60 min). */
async function runSingleStationWizard(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByText('הבא')) // step1 → step2
  await user.click(screen.getByRole('button', { name: 'זמן קבוע לכל לוחם' }))
  await user.type(screen.getByPlaceholderText('למשל: 90'), '60')
  await user.click(screen.getByText('הבא')) // step2 → step3
  await user.click(screen.getByText('הבא')) // step3 → step4
  await user.click(screen.getByText('צור לוח שמירה')) // step4 → result
  await waitFor(() => {
    expect(screen.getByTitle('לחץ לשינוי שם')).toBeTruthy()
  })
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Post-create state preservation', () => {
  it('participant names are visible in step4 after navigating back from result screen', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup3())
    renderApp()
    await runSingleStationWizard(user)

    // Back button should return to step4
    await user.click(screen.getByText('חזרה לעריכה'))

    // Step4 heading confirms we are on the right screen
    expect(screen.getByText('סקירה ועריכה')).toBeTruthy()

    // All three participants should still appear (session state preserved)
    expect(screen.getByText('Alice')).toBeTruthy()
    expect(screen.getByText('Bob')).toBeTruthy()
    expect(screen.getByText('Charlie')).toBeTruthy()
  })

  it('re-saving from step4 overwrites the schedule without creating a duplicate', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup3())
    renderApp()
    await runSingleStationWizard(user)

    // Navigate back and re-create
    await user.click(screen.getByText('חזרה לעריכה'))
    await user.click(screen.getByText('צור לוח שמירה'))

    await waitFor(() => {
      const schedules = getSchedules()
      expect(schedules).toHaveLength(1)
    })
  })

  it('re-saving from step4 replaces the shifts the first save recorded', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup3())
    renderApp()
    await runSingleStationWizard(user)

    await user.click(screen.getByText('חזרה לעריכה'))
    await user.click(screen.getByRole('button', { name: 'Alice' }))
    await user.clear(screen.getByDisplayValue('Alice'))
    await user.keyboard('Dana{Enter}')
    await user.click(screen.getByText('צור לוח שמירה'))
    await screen.findByTitle('לחץ לשינוי שם')

    const { participants } = getStatistics()
    expect(Object.keys(participants).sort()).toEqual(['Bob', 'Charlie', 'Dana'])
    for (const p of Object.values(participants)) {
      expect(p).toMatchObject({ totalShifts: 1, totalMinutes: 60 })
    }
  })
})

describe('Editing a list while the wizard still holds another one', () => {
  /** Leaves the wizard for home with the phone's back button and opens the older list to edit it. */
  async function editSavedList(user: ReturnType<typeof userEvent.setup>) {
    while (!screen.queryByText('רשימה קודמת')) await user.click(screen.getByText('phone back'))
    await user.click(screen.getByText('רשימה קודמת'))
    await user.click(await screen.findByText('חזרה לעריכה'))
    expect(screen.getByDisplayValue('רשימה קודמת')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dana' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Alice' })).toBeNull()
  }

  it('opens the picked list, and saving it leaves the list just created alone', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup3())
    upsertSchedule(makeSavedSchedule())
    renderApp(['/', '/schedule/new/step1'])
    await runSingleStationWizard(user)
    const created = getSchedules().find((s) => s.id !== 'saved')!

    await editSavedList(user)
    await user.click(screen.getByText('צור לוח שמירה'))
    await screen.findByTitle('לחץ לשינוי שם')

    const schedules = getSchedules()
    expect(schedules).toHaveLength(2)
    expect(schedules.find((s) => s.id === created.id)).toEqual(created)
    const saved = schedules.find((s) => s.id === 'saved')!
    expect(saved.name).toBe('רשימה קודמת')
    expect(saved.stations[0].participants.map((p) => p.name)).toEqual(['Dana'])
  })

  it('opens the picked list over a wizard abandoned before it was saved', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup3())
    upsertSchedule(makeSavedSchedule())
    renderApp(['/', '/schedule/new/step1'])
    await user.click(screen.getByText('הבא'))

    await editSavedList(user)
    await user.click(screen.getByText('צור לוח שמירה'))
    await screen.findByTitle('לחץ לשינוי שם')
    expect(getSchedules().map((s) => s.id)).toEqual(['saved'])
  })
})
