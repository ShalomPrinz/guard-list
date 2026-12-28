import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import SwapScreen from '@/features/schedule/screens/SwapScreen'
import { upsertSchedule, getScheduleById } from '@/features/schedule/storage/schedules'
import { upsertGroup } from '@/features/groups/storage/groups'
import { getStatistics } from '@/features/statistics/storage/statistics'
import type { Schedule } from '@/shared/types'

const slot = (name: string, startTime: string, endTime: string) => ({
  name,
  startTime,
  endTime,
  date: '2024-01-01',
  durationMinutes: 60,
})

const schedule: Schedule = {
  id: 'sched1',
  name: 'סבב',
  groupId: 'g1',
  createdAt: '2024-01-01T20:00:00Z',
  date: '2024-01-01',
  stations: [
    {
      stationConfigId: 's1',
      stationName: 'ש"ג',
      stationType: 'time-based',
      participants: [slot('Alice', '20:00', '21:00'), slot('Bob', '21:00', '22:00')],
    },
    {
      stationConfigId: 's2',
      stationName: 'גג',
      stationType: 'time-based',
      participants: [slot('Dana', '20:00', '22:00')],
    },
  ],
  unevenDistributionMode: 'equal-duration',
}

function seed(...extra: string[]) {
  const members = ['Alice', 'Bob', 'Dana', ...extra].map((name) => ({
    id: name,
    name,
    availability: 'base' as const,
  }))
  upsertGroup({ id: 'g1', name: 'מחלקה', members, createdAt: '2024-01-01T00:00:00Z' })
  upsertSchedule(schedule)
}

function renderSwap() {
  return render(
    <WizardProvider>
      <MemoryRouter initialEntries={['/schedule/sched1/swap']}>
        <Routes>
          <Route path="/schedule/:scheduleId/swap" element={<SwapScreen />} />
          <Route path="/schedule/:scheduleId/result" element={<div>Result</div>} />
        </Routes>
      </MemoryRouter>
    </WizardProvider>,
  )
}

const names = () =>
  getScheduleById('sched1')!.stations.map((st) => st.participants.map((p) => p.name))

afterEach(() => vi.restoreAllMocks())

describe('SwapScreen', () => {
  it('lists every warrior with his hours and a button each', () => {
    seed()
    renderSwap()
    expect(screen.getByText('20:00–21:00')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /^החלף את/ })).toHaveLength(3)
  })

  it('puts an unassigned warrior in his place and never brings the one swapped out back', async () => {
    const user = userEvent.setup()
    seed('Ron')
    renderSwap()
    await user.click(screen.getByRole('button', { name: 'החלף את Bob' }))
    expect(names()).toEqual([['Alice', 'Ron'], ['Dana']])
    expect(screen.getByText('Ron')).toBeTruthy()
    expect(getStatistics().participants['Ron'].history[0].startTime).toBe('21:00')

    // Bob is unassigned now, but out of the draw, so no one is left
    await user.click(screen.getByRole('button', { name: 'החלף את Alice' }))
    expect(screen.getByRole('dialog', { name: 'אין מי שיחליף' })).toBeTruthy()
    expect(names()).toEqual([['Alice', 'Ron'], ['Dana']])
  })

  it('with no one available, removes him and moves the rest of his station a slot earlier', async () => {
    const user = userEvent.setup()
    seed()
    renderSwap()
    await user.click(screen.getByRole('button', { name: 'החלף את Alice' }))
    const dialog = screen.getByRole('dialog', { name: 'אין מי שיחליף' })
    await user.click(within(dialog).getByRole('button', { name: 'ביטול' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(names()).toEqual([['Alice', 'Bob'], ['Dana']])

    await user.click(screen.getByRole('button', { name: 'החלף את Alice' }))
    await user.click(screen.getByRole('button', { name: 'הורדה מהרשימה' }))
    expect(getScheduleById('sched1')!.stations[0].participants).toEqual([
      slot('Bob', '20:00', '21:00'),
    ])
  })

  it("won't empty a station of its only warrior", async () => {
    const user = userEvent.setup()
    seed()
    renderSwap()
    await user.click(screen.getByRole('button', { name: 'החלף את Dana' }))
    const dialog = screen.getByRole('dialog', { name: 'אין מי שיחליף' })
    expect(within(dialog).queryByRole('button', { name: 'הורדה מהרשימה' })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'סגירה' }))
    expect(names()).toEqual([['Alice', 'Bob'], ['Dana']])
  })

  const button = (name: string | RegExp) => screen.getByRole('button', { name })
  const UNDO = 'בטל את השינוי האחרון'

  it('takes changes back one by one, with the hours, the statistics, a custom text and the draw', async () => {
    const user = userEvent.setup()
    seed('Ron')
    const original = { ...schedule, customWhatsAppText: 'טקסט' }
    upsertSchedule(original)
    renderSwap()
    expect(button(UNDO)).toHaveProperty('disabled', true)

    await user.click(button('החלף את Bob'))
    await user.click(button('החלף את Alice'))
    await user.click(button('הורדה מהרשימה'))
    expect(names()).toEqual([['Ron'], ['Dana']])

    await user.click(button(UNDO))
    expect(names()).toEqual([['Alice', 'Ron'], ['Dana']])
    expect(getScheduleById('sched1')!.customWhatsAppText).toBeUndefined()
    await user.click(button(UNDO))
    expect(getScheduleById('sched1')).toEqual(original)
    expect(getStatistics().participants['Ron']).toBeUndefined()
    expect(getStatistics().participants['Alice'].totalShifts).toBe(1)
    expect(button(UNDO)).toHaveProperty('disabled', true)

    // Bob is back on the list, so the draw is as it was: only Ron
    await user.click(button('החלף את Alice'))
    expect(names()).toEqual([['Ron', 'Bob'], ['Dana']])
  })

  it('swaps a chosen pair, picked in either order', async () => {
    const user = userEvent.setup()
    seed('Ron', 'Tal')
    renderSwap()
    await user.click(button('בחירת חילוף'))
    await user.click(button(/Bob/))
    expect(button(/Bob/).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('מי נכנס במקום Bob?')).toBeTruthy()
    await user.click(button('Tal'))
    expect(getScheduleById('sched1')!.stations[0].participants[1]).toEqual(
      slot('Tal', '21:00', '22:00'),
    )

    // Bob was swapped out here, so only a choice can bring him back
    await user.click(button('בחירת חילוף'))
    await user.click(button('Bob'))
    expect(screen.getByText('במקום מי נכנס Bob?')).toBeTruthy()
    await user.click(button(/Dana/))
    expect(names()).toEqual([['Alice', 'Tal'], ['Bob']])
  })

  it('clears a pick on a second tap, and closes without swapping', async () => {
    const user = userEvent.setup()
    seed('Ron')
    renderSwap()
    await user.click(button('בחירת חילוף'))
    await user.click(button(/Bob/))
    await user.click(button(/Bob/))
    await user.click(button('Ron'))
    await user.click(button('Ron'))
    await user.click(button(/Alice/))
    expect(names()).toEqual([['Alice', 'Bob'], ['Dana']])
    await user.click(button('סגור'))
    expect(button('החלף את Alice')).toBeTruthy()
    expect(names()).toEqual([['Alice', 'Bob'], ['Dana']])
  })

  it('says so when there is no one to choose', async () => {
    const user = userEvent.setup()
    seed()
    renderSwap()
    await user.click(button('בחירת חילוף'))
    const dialog = screen.getByRole('dialog', { name: 'אין מי שיחליף' })
    await user.click(within(dialog).getByRole('button', { name: 'סגירה' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('goes back to the result with סיום', async () => {
    const user = userEvent.setup()
    seed()
    renderSwap()
    await user.click(screen.getByRole('button', { name: 'סיום' }))
    expect(screen.getByText('Result')).toBeTruthy()
  })
})
