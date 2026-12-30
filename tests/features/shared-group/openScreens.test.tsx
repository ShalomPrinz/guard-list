// What an open screen does when someone who shares the group changes what it shows.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

import { toast } from 'react-toastify'
import WizardsFollowGroup from '@/app/WizardsFollowGroup'
import BirthdayMessageScreen from '@/features/groups/screens/BirthdayMessageScreen'
import GroupEditScreen from '@/features/groups/screens/GroupEditScreen'
import { updateGroup, updateMember, upsertGroup } from '@/features/groups/storage/groups'
import ContinueRoundScreen from '@/features/schedule/screens/ContinueRoundScreen'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import Step1_Stations from '@/features/schedule/screens/Step1_Stations'
import Step2_Time from '@/features/schedule/screens/Step2_Time'
import Step3_Order from '@/features/schedule/screens/Step3_Order'
import SwapScreen from '@/features/schedule/screens/SwapScreen'
import UniteScreen from '@/features/schedule/screens/UniteScreen'
import {
  deleteSchedule,
  getScheduleById,
  updateScheduleName,
  updateScheduleStations,
  upsertSchedule,
} from '@/features/schedule/storage/schedules'
import { WizardProvider } from '@/features/schedule/WizardContext'
import NameDrawScreen from '@/features/short-list/screens/NameDrawScreen'
import { ShortListWizardProvider } from '@/features/short-list/ShortListWizardContext'
import type { Schedule, ScheduleStation } from '@/shared/types'

const station = (...names: string[]): ScheduleStation => ({
  stationConfigId: 'st1',
  stationName: 'שער',
  stationType: 'time-based',
  participants: names.map((name, i) => ({
    name,
    startTime: `1${i}:00`,
    endTime: `1${i + 1}:00`,
    date: '2026-01-01',
    durationMinutes: 60,
  })),
})
const list = (id: string): Schedule => ({
  id,
  name: `סבב ${id}`,
  groupId: 'g1',
  createdAt: '2026-01-01T10:00:00.000Z',
  date: '2026-01-01',
  stations: [station('אבי', 'בני')],
  unevenDistributionMode: 'equal-duration',
})

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <WizardProvider>
        <ShortListWizardProvider>
          <WizardsFollowGroup />
          <Routes>
            <Route path="/" element={<div>הבית</div>} />
            <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
            <Route path="/group/:groupId/message/:memberId" element={<BirthdayMessageScreen />} />
            <Route path="/schedule/new/step1" element={<Step1_Stations />} />
            <Route path="/schedule/new/step2" element={<Step2_Time />} />
            <Route path="/schedule/new/step3" element={<Step3_Order />} />
            <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
            <Route path="/schedule/:scheduleId/swap" element={<SwapScreen />} />
            <Route path="/schedule/:scheduleId/continue" element={<ContinueRoundScreen />} />
            <Route path="/schedule/:scheduleId/unite/:targetScheduleId" element={<UniteScreen />} />
            <Route path="/short-list/step1/:groupId" element={<NameDrawScreen />} />
          </Routes>
        </ShortListWizardProvider>
      </WizardProvider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

/** A change that comes from the friend's phone, while the screen is open. */
const fromFriend = (change: () => unknown) => act(() => void change())
const remove = (id: string) =>
  fromFriend(() =>
    updateGroup('g1', (g) => ({ ...g, members: g.members.filter((m) => m.id !== id) })),
  )
const names = () => getScheduleById('a')!.stations.map((s) => s.participants.map((p) => p.name))
const tap = (user: ReturnType<typeof userEvent.setup>, name: string | RegExp) =>
  user.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.clearAllMocks()
  const members = ['אבי', 'בני', 'גדי'].map((name, i) => ({
    id: `m${i}`,
    name,
    availability: 'base' as const,
  }))
  upsertGroup({ id: 'g1', name: 'מחלקה', members, createdAt: '' })
  upsertSchedule(list('a'))
  upsertSchedule(list('b'))
})

describe('a list that was deleted', () => {
  it.each(['result', 'swap', 'continue', 'unite/b'])('closes its %s screen', (page) => {
    open(`/schedule/a/${page}`)
    fromFriend(() => deleteSchedule('a'))
    expect(screen.getByText('הבית')).toBeTruthy()
    expect(vi.mocked(toast.info).mock.calls).toEqual([['לוח השמירה הזה נמחק בטלפון אחר']])
  })

  it('that was never here still says that it was not found', () => {
    open('/schedule/zz/result')
    expect(screen.getByText('לוח שמירה לא נמצא.')).toBeTruthy()
    expect(toast.info).not.toHaveBeenCalled()
  })
})

describe('the result screen', () => {
  it('shows a new name, and a rename left as it was opened does not undo it', async () => {
    const user = open('/schedule/a/result')
    fromFriend(() => updateScheduleName('a', 'שם של החבר'))
    expect(screen.getByTitle('לחץ לשינוי שם').textContent).toBe('שם של החבר')

    await user.click(screen.getByTitle('לחץ לשינוי שם'))
    fromFriend(() => updateScheduleName('a', 'שם שני'))
    await user.keyboard('{Enter}')
    expect(getScheduleById('a')!.name).toBe('שם שני')
    expect(screen.getByTitle('לחץ לשינוי שם').textContent).toBe('שם שני')
  })

  it('warns that a text being edited is of the list as it was', async () => {
    const user = open('/schedule/a/result')
    await tap(user, 'ערוך טקסט')
    expect(screen.queryByText(/הלוח השתנה בינתיים/)).toBeNull()
    fromFriend(() => updateScheduleStations('a', { stations: [station('גדי', 'בני')] }))
    expect(screen.getByText(/הלוח השתנה בינתיים/)).toBeTruthy()
    await tap(user, 'בטל')
    expect(document.querySelector('pre')!.textContent).toContain('גדי')
  })
})

describe('the swap screen', () => {
  it('has nothing to undo once the friend changed the list, so their change stays', async () => {
    const user = open('/schedule/a/swap')
    await tap(user, 'החלף את אבי')
    expect(names()).toEqual([['גדי', 'בני']])
    expect(toast.info).not.toHaveBeenCalled()
    fromFriend(() => updateScheduleStations('a', { stations: [station('גדי', 'אבי')] }))
    expect(toast.info).toHaveBeenCalledWith('הלוח השתנה בטלפון אחר')
    const undo = screen.getByRole<HTMLButtonElement>('button', { name: 'בטל את השינוי האחרון' })
    expect(undo.disabled).toBe(true)
    // And goes on from there
    await tap(user, 'החלף את אבי')
    expect(names()).toEqual([['גדי', 'בני']])
    await user.click(undo)
    expect(names()).toEqual([['גדי', 'אבי']])
  })

  it('drops a pick and a question about a row that is gone', async () => {
    const user = open('/schedule/a/swap')
    await tap(user, 'בחירת חילוף')
    await tap(user, /בני/)
    fromFriend(() => updateScheduleStations('a', { stations: [station('אבי')] }))
    expect(screen.getByRole('button', { name: 'בחירת חילוף' })).toBeTruthy()

    remove('m1')
    remove('m2')
    fromFriend(() => updateScheduleStations('a', { stations: [station('אבי', 'דן')] }))
    await tap(user, 'החלף את דן')
    expect(screen.getByRole('dialog')).toBeTruthy()
    fromFriend(() => updateScheduleStations('a', { stations: [station('אבי')] }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('someone who was removed', () => {
  it('closes their open sheet, and the question about removing them', async () => {
    const user = open('/group/g1/edit?member=m0')
    await tap(user, 'עריכה')
    remove('m0')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(vi.mocked(toast.info).mock.calls).toEqual([['"אבי" כבר לא בקבוצה']])

    await tap(user, 'בני')
    await tap(user, 'הסר חבר')
    remove('m1')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(toast.info).toHaveBeenCalledTimes(2)
  })

  it('is not told of a removal made here', async () => {
    const user = open('/group/g1/edit?member=m0')
    await tap(user, 'הסר חבר')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'הסרה' }))
    expect(screen.queryByRole('button', { name: 'אבי' })).toBeNull()
    expect(toast.info).not.toHaveBeenCalled()
  })

  it('closes their birthday message, back to the group', () => {
    open('/group/g1/message/m0')
    remove('m0')
    expect(screen.getByRole('heading', { name: 'עריכת קבוצה' })).toBeTruthy()
    expect(toast.info).toHaveBeenCalledWith('"אבי" כבר לא בקבוצה')
  })

  it('leaves the order board, where someone renamed stays in place', async () => {
    const user = open('/schedule/new/step1')
    await tap(user, 'הבא')
    await tap(user, 'זמן קבוע לכל לוחם')
    await user.type(screen.getByLabelText('משך קבוע לכל שומר (דקות)'), '60')
    await tap(user, 'הבא')
    expect(screen.getByText('אבי')).toBeTruthy()
    remove('m0')
    fromFriend(() => updateMember('g1', 'm1', (m) => ({ ...m, name: 'בנימין' })))
    expect(screen.queryByText('אבי')).toBeNull()
    expect(screen.getByText('בנימין')).toBeTruthy()
    expect(vi.mocked(toast.info).mock.calls).toEqual([['"אבי" כבר לא בקבוצה']])
    // Step 2 holds the board in the session
    await tap(user, 'חזרה')
    remove('m2')
    await tap(user, 'הבא')
    expect(screen.queryByText('גדי')).toBeNull()
    expect(screen.getByText('בנימין')).toBeTruthy()
  })

  it('leaves the name draw', async () => {
    const user = open('/short-list/step1/g1')
    await user.clear(screen.getByLabelText('מספר לוחמים'))
    await user.type(screen.getByLabelText('מספר לוחמים'), '3')
    expect(screen.getByText('אבי')).toBeTruthy()
    remove('m0')
    expect(screen.queryByText('אבי')).toBeNull()
    expect(screen.getByText('בני')).toBeTruthy()
  })
})
