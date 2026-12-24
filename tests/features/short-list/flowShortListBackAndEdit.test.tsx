/**
 * E2E flow test — Short-list back navigation fix.
 *
 * This test verifies the core fix: that the short-list session survives navigation
 * from Step2 to ResultScreen, so the back button can correctly navigate back to Step2.
 *
 * Before the fix:
 * - clearSession() was called in ShortListStep2 line 80 before navigation
 * - By the time ResultScreen rendered, the session was already null
 * - Back button condition `if (shortListSession)` evaluated to false
 * - Back navigation went to home instead of Step2
 *
 * After the fix:
 * - clearSession() is NOT called in ShortListStep2 before navigation
 * - Session survives to ResultScreen
 * - Back button can correctly detect session and navigate to Step2
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import { ShortListWizardProvider } from '@/features/short-list/ShortListWizardContext'
import HomeScreen from '@/app/HomeScreen'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import ShortListStep2 from '@/features/short-list/screens/ShortListStep2'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import FallbackScreen from '@/app/FallbackScreen'
import { upsertGroup } from '@/features/groups/storage/groups'
import { saveStationsConfig } from '@/features/schedule/storage/stationsConfig'
import { getSchedules, upsertSchedule } from '@/features/schedule/storage/schedules'
import { getStatistics } from '@/features/statistics/storage/statistics'
import type { Group, Schedule } from '@/shared/types'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeGroup(): Group {
  return {
    id: 'g1',
    name: 'מחלקה א',
    members: [
      { id: 'm1', name: 'Alice', availability: 'base' },
      { id: 'm2', name: 'Bob', availability: 'base' },
    ],
    createdAt: new Date().toISOString(),
  }
}

function renderFullApp(initialPath = '/short-list/step1/g1') {
  return render(
    <ShortListWizardProvider>
      <WizardProvider>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/short-list/step1/:groupId" element={<Step1_Stations />} />
            <Route path="/short-list/step2" element={<ShortListStep2 />} />
            <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
            <Route path="/fallback" element={<FallbackScreen />} />
          </Routes>
        </MemoryRouter>
      </WizardProvider>
    </ShortListWizardProvider>,
  )
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Short-list back navigation fix', () => {
  it('session persists from Step2 through ResultScreen to enable back button', async () => {
    const user = userEvent.setup()

    // Setup: create group and station config
    const group = makeGroup()
    upsertGroup(group)
    saveStationsConfig([{ id: 'st1', name: 'עמדה 1', type: 'time-based' }])

    renderFullApp()

    // Navigate from Step1 to Step2
    const nextBtn = screen.getByText('הבא')
    await user.click(nextBtn)

    await waitFor(() => {
      expect(screen.getByText('הגדרת רשימה קצרה')).toBeTruthy()
    })

    // Verify Step2 form is visible
    const createBtn = screen.getByRole('button', { name: /צור רשימה/ })
    expect(createBtn).toBeTruthy()

    // Click create — this will generate schedule and navigate to ResultScreen
    await user.click(createBtn)

    // Wait for ResultScreen to render
    await waitFor(() => {
      expect(screen.getByTitle('לחץ לשינוי שם')).toBeTruthy()
    })

    // Now verify the back button works — it should navigate back to Step2 with session intact
    const backBtn = screen.getByRole('button', { name: /חזרה לעריכה/ })
    expect(backBtn).toBeTruthy()

    // Click back
    await user.click(backBtn)

    // Should be back in Step2 with form visible
    await waitFor(() => {
      expect(screen.getByText('הגדרת רשימה קצרה')).toBeTruthy()
    })

    // Verify form state is preserved
    expect(screen.getByRole('button', { name: /צור רשימה/ })).toBeTruthy()
  })

  it('back button works when opening short-list schedule from history', async () => {
    const user = userEvent.setup()

    // Setup: create group, station config, and a short-list schedule
    const group = makeGroup()
    upsertGroup(group)
    saveStationsConfig([{ id: 'st1', name: 'עמדה 1', type: 'time-based' }])

    // Create a schedule marked as created from short-list
    const shortListSchedule: Schedule = {
      id: 'sched2',
      name: 'רשימת שמירה',
      groupId: 'g1',
      createdAt: new Date().toISOString(),
      date: '2026-04-05',
      createdFromShortList: true,
      stations: [
        {
          stationConfigId: 'st1',
          stationName: 'עמדה 1',
          stationType: 'time-based',
          participants: [
            {
              name: 'Alice',
              startTime: '14:00',
              endTime: '15:00',
              date: '2026-04-05',
              durationMinutes: 60,
            },
          ],
        },
      ],
      unevenDistributionMode: 'equal-duration',
    }
    upsertSchedule(shortListSchedule)

    // Navigate directly to ResultScreen (simulating opening from history)
    renderFullApp(`/schedule/sched2/result`)

    // Wait for ResultScreen to load
    await waitFor(() => {
      expect(screen.getByTitle('לחץ לשינוי שם')).toBeTruthy()
    })

    // Click back button
    const backBtn = screen.getByRole('button', { name: /חזרה לעריכה/ })
    await user.click(backBtn)

    // Should navigate to short-list Step2 and reconstruct the session
    await waitFor(() => {
      expect(screen.getByText('הגדרת רשימה קצרה')).toBeTruthy()
    })
  })

  it('back from a reopened short list works without a saved stations config', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    upsertSchedule({
      id: 'sched3',
      name: 'רשימה קצרה',
      groupId: 'g1',
      createdAt: new Date().toISOString(),
      date: '2026-04-05',
      createdFromShortList: true,
      stations: [
        {
          stationConfigId: 'sl-st1',
          stationName: 'עמדה 1',
          stationType: 'time-based',
          participants: [
            {
              name: 'Alice',
              startTime: '14:00',
              endTime: '14:45',
              date: '2026-04-05',
              durationMinutes: 45,
            },
          ],
        },
      ],
      unevenDistributionMode: 'equal-duration',
    })

    renderFullApp('/schedule/sched3/result')
    await user.click(await screen.findByRole('button', { name: /חזרה לעריכה/ }))

    await waitFor(() => expect(screen.getByText('הגדרת רשימה קצרה')).toBeTruthy())
    expect(screen.getByText(/סך הכל: 1 חיילים/)).toBeTruthy()
  })

  it('goes back a step at a time from Step2, then home', async () => {
    const user = userEvent.setup()

    // Setup
    const group = makeGroup()
    upsertGroup(group)
    saveStationsConfig([{ id: 'st1', name: 'עמדה 1', type: 'time-based' }])

    renderFullApp()

    // Navigate to Step2
    const nextBtn = screen.getByText('הבא')
    await user.click(nextBtn)

    await waitFor(() => {
      expect(screen.getByText('הגדרת רשימה קצרה')).toBeTruthy()
    })

    await user.click(screen.getByRole('button', { name: 'חזרה' }))
    expect(screen.getByText('הגדרת עמדות')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'חזרה' }))

    await waitFor(() => {
      expect(screen.getByText(/קבוצות שמורות/)).toBeTruthy()
    })
  })

  it('creating again after Back replaces the list, its hours and keeps its new name', async () => {
    const user = userEvent.setup()
    upsertGroup({ ...makeGroup(), members: [makeGroup().members[0]] })
    renderFullApp()
    await user.click(screen.getByText('הבא'))
    await user.click(screen.getByRole('button', { name: /צור רשימה/ }))
    await user.click(await screen.findByTitle('לחץ לשינוי שם'))
    await user.clear(screen.getByLabelText('שם הסבב'))
    await user.keyboard('סבב לילה{Enter}')

    await user.click(screen.getByRole('button', { name: /חזרה לעריכה/ }))
    const minutes = screen.getAllByRole('spinbutton')[0]
    await user.clear(minutes)
    await user.type(minutes, '45')
    await user.click(screen.getByRole('button', { name: /צור רשימה/ }))
    await screen.findByTitle('לחץ לשינוי שם')

    expect(getSchedules()).toHaveLength(1)
    expect(getSchedules()[0].name).toBe('סבב לילה')
    expect(getStatistics().participants['Alice']).toMatchObject({
      totalShifts: 1,
      totalMinutes: 45,
    })
  })

  it('Back opens the list on screen, not one left in an older session', async () => {
    const user = userEvent.setup()
    const older: Schedule = {
      id: 'older',
      name: 'ישנה',
      groupId: 'g1',
      createdAt: new Date().toISOString(),
      date: '2026-04-05',
      createdFromShortList: true,
      stations: [
        {
          stationConfigId: 'st1',
          stationName: 'עמדה 1',
          stationType: 'time-based',
          participants: [
            {
              name: 'Alice',
              startTime: '14:00',
              endTime: '14:25',
              date: '2026-04-05',
              durationMinutes: 25,
            },
          ],
        },
      ],
      unevenDistributionMode: 'equal-duration',
    }
    upsertGroup(makeGroup())
    upsertSchedule(older)
    render(
      <ShortListWizardProvider>
        <WizardProvider>
          <MemoryRouter initialEntries={['/short-list/step1/g1']}>
            <Link to="/schedule/older/result">ישנה</Link>
            <Routes>
              <Route path="/short-list/step1/:groupId" element={<Step1_Stations />} />
              <Route path="/short-list/step2" element={<ShortListStep2 />} />
              <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
            </Routes>
          </MemoryRouter>
        </WizardProvider>
      </ShortListWizardProvider>,
    )
    await user.click(screen.getByText('הבא'))
    await user.click(screen.getByRole('button', { name: /צור רשימה/ }))
    await screen.findByTitle('לחץ לשינוי שם')

    await user.click(screen.getByRole('link', { name: 'ישנה' }))
    await user.click(await screen.findByRole('button', { name: /חזרה לעריכה/ }))
    expect(screen.getAllByRole('spinbutton')[0]).toHaveProperty('value', '25')
  })

  it('stays the same list through step 1, and becomes a new one from Home', async () => {
    const user = userEvent.setup()
    upsertGroup(makeGroup())
    render(
      <ShortListWizardProvider>
        <WizardProvider>
          <MemoryRouter initialEntries={['/short-list/step1/g1']}>
            <Link to="/">בית</Link>
            <Routes>
              <Route path="/" element={<HomeScreen />} />
              <Route path="/short-list/step1/:groupId" element={<Step1_Stations />} />
              <Route path="/short-list/step2" element={<ShortListStep2 />} />
              <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
            </Routes>
          </MemoryRouter>
        </WizardProvider>
      </ShortListWizardProvider>,
    )
    const create = async () => {
      await user.click(screen.getByText('הבא'))
      await user.click(screen.getByRole('button', { name: /צור רשימה/ }))
      await screen.findByTitle('לחץ לשינוי שם')
    }
    await create()
    await user.click(screen.getByRole('button', { name: /חזרה לעריכה/ }))
    await user.click(screen.getByRole('button', { name: 'חזרה' }))
    await create()
    expect(getSchedules()).toHaveLength(1)

    // Leaving without the logo keeps the session, as the phone's back button does
    await user.click(screen.getByRole('link', { name: 'בית' }))
    await user.click(screen.getByRole('button', { name: 'רשימה קצרה' }))
    await create()
    expect(getSchedules()).toHaveLength(2)
  })
})
