/**
 * Flow tests for Step4_Review — the list's name and creating it — and for a station's timing modal in
 * Step3_Order, whose hours the created list must hold.
 */
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import Step4_Review from '@/features/schedule/screens/Step4_Review'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import { upsertGroup } from '@/features/groups/storage/groups'
import { getSchedules, upsertSchedule } from '@/features/schedule/storage/schedules'
import { formatDate, localToday } from '@/shared/logic/formatting'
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

function renderApp(path = '/schedule/new/step1') {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={[path]}>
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

async function navigateToStep3(user: ReturnType<typeof userEvent.setup>, startHour?: string) {
  await user.click(screen.getByText('הבא'))
  await user.click(screen.getByRole('button', { name: 'זמן קבוע לכל לוחם' }))
  await user.type(screen.getByPlaceholderText('למשל: 90'), '60')
  if (startHour) await typeHour(user, 0, startHour)
  await user.click(screen.getByText('הבא'))
  expect(screen.getByText('סדר שומרים')).toBeTruthy()
}

async function navigateToStep4(user: ReturnType<typeof userEvent.setup>) {
  await navigateToStep3(user)
  await user.click(screen.getByText('הבא'))
  expect(screen.getByText('שם וציטוט')).toBeTruthy()
}

/** Types an hour into the `index`-th desktop time picker. */
async function typeHour(user: ReturnType<typeof userEvent.setup>, index: number, hour: string) {
  const input = screen.getAllByRole('textbox', { name: 'שעות' })[index]
  await user.clear(input)
  await user.type(input, hour)
}

async function openTiming(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /הגדרות תזמון עמדה/ }))
  return screen.findByRole('dialog')
}

async function saveTiming(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'שמור' }))
}

/** Every start hour on Step 3's rows, in order. */
const rowHours = () => screen.getAllByText(/^\d{2}:\d{2}$/).map((el) => el.textContent)

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Step4_Review', () => {
  it('asks for the name and the quote, without the guards again', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    expect(screen.getByText('שלב 4 מתוך 4')).toBeTruthy()
    expect(screen.getByLabelText('שם לוח השמירה')).toBeTruthy()
    expect(screen.getByText('ציטוט')).toBeTruthy()
    expect(screen.queryByText('Alice')).toBeNull()
    expect(screen.queryByRole('button', { name: /תזמון/ })).toBeNull()
  })
})

describe('Step4_Review — schedule creation', () => {
  it('creates a schedule and saves it to localStorage', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep4(user)

    await user.click(screen.getByText('צור לוח שמירה'))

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

    await user.click(screen.getByText('צור לוח שמירה'))

    await waitFor(() => {
      // Result screen shows the lock emoji and schedule name
      expect(screen.getByTitle('לחץ לשינוי שם')).toBeTruthy()
    })
  })
})

describe('Step3_Order — station timing', () => {
  it('opens with the station hours, and ביטול drops the draft', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep3(user)

    const dialog = await openTiming(user)
    expect(within(dialog).getByText('שעת התחלה')).toBeTruthy()
    expect(within(dialog).getByText('שעת סיום')).toBeTruthy()
    expect(within(dialog).getByText('עיגול משמרת')).toBeTruthy()
    // 20:00 to 23:00 is one day, so no dates
    expect(within(dialog).queryByText(formatDate(localToday()))).toBeNull()

    await typeHour(user, 0, '22')
    await user.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rowHours()).toEqual(['20:00', '21:00', '22:00'])
  })

  it('shows both dates when the station crosses midnight', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep3(user, '23')

    const dialog = await openTiming(user)
    const today = localToday()
    expect(within(dialog).getByText(formatDate(today))).toBeTruthy()
    expect(within(dialog).getByText(formatDate(addDaysToDate(today, 1)))).toBeTruthy()
  })

  it('a new end hour re-times the rows, stays through Back and Next, and is in the list', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep3(user)

    await openTiming(user)
    await typeHour(user, 1, '21')
    await saveTiming(user)
    expect(rowHours()).toEqual(['20:00', '20:20', '20:40'])
    expect(screen.getByText('זמן שמירה לכל לוחם: 20 דקות')).toBeTruthy()

    await user.click(screen.getByText('הבא'))
    await user.click(screen.getByText('חזרה'))
    expect(rowHours()).toEqual(['20:00', '20:20', '20:40'])
    await user.click(screen.getByText('חזרה'))
    await user.click(screen.getByText('הבא'))
    expect(rowHours()).toEqual(['20:00', '20:20', '20:40'])

    // One less in the station splits the same hour again
    await user.click(screen.getAllByLabelText('הסר')[0])
    expect(rowHours()).toEqual(['20:00', '20:30'])
    await user.click(screen.getByText('הבא'))
    await user.click(screen.getByText('צור לוח שמירה'))
    await waitFor(() => expect(getSchedules()).toHaveLength(1))
    const { participants } = getSchedules()[0].stations[0]
    expect(participants.map((p) => p.startTime)).toEqual(['20:00', '20:30'])
    expect(participants[1].endTime).toBe('21:00')
  })

  it("gives way to new times from Step 2, which replace the station's own end", async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    renderApp()
    await navigateToStep3(user)
    await openTiming(user)
    await typeHour(user, 1, '21')
    await saveTiming(user)

    await user.click(screen.getByText('חזרה'))
    await typeHour(user, 0, '14')
    await user.click(screen.getByText('הבא'))
    expect(rowHours()).toEqual(['14:00', '15:00', '16:00'])
  })
})

describe('Reopening a saved list', () => {
  it('keeps shifts of different lengths and names no longer in the group', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    const shift = (name: string, startTime: string, endTime: string, durationMinutes: number) => ({
      name,
      startTime,
      endTime,
      date: '2026-01-15',
      durationMinutes,
    })
    const stations = [
      {
        stationConfigId: 'a',
        stationName: 'שער',
        stationType: 'time-based' as const,
        participants: [
          shift('Alice', '20:00', '20:45', 45),
          shift('אורח', '20:45', '22:15', 90),
          shift('Bob', '22:15', '23:00', 45),
        ],
      },
      {
        stationConfigId: 'b',
        stationName: 'סיור',
        stationType: 'time-based' as const,
        participants: [shift('Dana', '20:00', '23:00', 180)],
      },
    ]
    upsertSchedule({
      id: 'old',
      name: 'ישנה',
      groupId: 'g1',
      createdAt: '2026-01-15T18:00:00.000Z',
      date: '2026-01-15',
      stations,
      unevenDistributionMode: 'equal-duration',
    })
    renderApp('/schedule/old/result')

    await user.click(screen.getByText('חזרה לעריכה'))
    await user.click(screen.getByText('חזרה'))
    expect(rowHours()).toEqual(['20:00', '20:45', '22:15', '20:00'])
    expect(screen.getByText('זמן שמירה לכל לוחם: 45 עד 90 דקות')).toBeTruthy()
    await user.click(screen.getByText('הבא'))
    await user.click(screen.getByText('צור לוח שמירה'))
    await screen.findByTitle('לחץ לשינוי שם')
    expect(getSchedules()).toHaveLength(1)
    expect(getSchedules()[0].stations).toEqual(stations)
  })
})
