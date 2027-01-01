// The sharing sheet, the join screen, and the questions before deleting and resetting.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}))
vi.mock('@/services/sharedGroup')
vi.mock('@/shared/logic/busy', () => ({ visiblyBusy: (work: Promise<unknown>) => work }))

import { toast } from 'react-toastify'
import HomeScreen from '@/app/HomeScreen'
import GroupEditScreen from '@/features/groups/screens/GroupEditScreen'
import { getGroups, upsertGroup } from '@/features/groups/storage/groups'
import JoinGroupScreen from '@/features/shared-group/screens/JoinGroupScreen'
import { getShare, putShare } from '@/features/shared-group/storage/shares'
import { syncShare } from '@/features/shared-group/storage/shareSync'
import { upsertSchedule } from '@/features/schedule/storage/schedules'
import { ShortListWizardProvider } from '@/features/short-list/ShortListWizardContext'
import StatisticsScreen from '@/features/statistics/screens/StatisticsScreen'
import { getStatistics, recordScheduleShifts } from '@/features/statistics/storage/statistics'
import * as server from '@/services/sharedGroup'
import type { Group, GroupShare } from '@/shared/types'

const LINK = 'a'.repeat(43)
const NEW_LINK = 'b'.repeat(43)
const group: Group = {
  id: 'g1',
  name: 'מחלקה',
  members: [{ id: 'm1', name: 'אבי', availability: 'base' }],
  createdAt: '',
}

const share = (more: Partial<GroupShare> = {}) =>
  putShare(
    'g1',
    {
      shareId: 's'.repeat(43),
      joined: false,
      rev: 1,
      people: ['dana', 'noam'],
      pending: {},
      places: {},
      uncounted: [],
      ...more,
    },
    localStorage,
  )

function Address() {
  const { pathname, hash } = useLocation()
  return <output>{pathname + hash}</output>
}

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ShortListWizardProvider>
        <Address />
        <Routes>
          <Route path="/" element={<HomeScreen />} />
          <Route path="/group/:groupId/edit" element={<GroupEditScreen />} />
          <Route path="/join-group" element={<JoinGroupScreen />} />
          <Route path="/statistics" element={<StatisticsScreen />} />
        </Routes>
      </ShortListWizardProvider>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const address = () => document.querySelector('output')!.textContent
/** The answer to every action goes through the sync queue, a few promises long. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  Reflect.deleteProperty(navigator, 'standalone')
  localStorage.setItem('username', 'dana')
  upsertGroup(group)
  vi.mocked(server.createSharedGroup).mockResolvedValue()
  vi.mocked(server.leaveSharedGroupOnServer).mockResolvedValue()
  vi.mocked(server.newSharedGroupInvite).mockResolvedValue(LINK)
  vi.mocked(server.syncSharedGroup).mockResolvedValue({ rev: 1, full: false, items: [] })
})

describe('the sharing sheet', () => {
  it('shows no link while there is no answer, and gives it on a second try', async () => {
    vi.mocked(server.syncSharedGroup).mockRejectedValueOnce(new Error('no answer'))
    const user = open('/group/g1/edit')
    await user.click(button('שיתוף הקבוצה'))
    await user.click(button('יצירת קישור'))
    expect(await screen.findByText('אין כרגע חיבור לשרת, ולכן לא נוצר קישור.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'העתק' })).toBeNull()
    await user.click(button('נסה שוב'))
    expect(await screen.findByRole('button', { name: 'העתק' })).toBeTruthy()
    expect(screen.queryByText(/לא נוצר קישור/)).toBeNull()
  })

  it('asks before replacing a link, and offers neither when the answer is lost', async () => {
    share({ people: ['dana'], invite: LINK })
    const user = open('/group/g1/edit')
    await user.click(button(/^שיתוף הקבוצה/))
    await user.click(button('קישור חדש במקום הזה'))
    await user.click(button('ביטול'))
    expect(server.newSharedGroupInvite).not.toHaveBeenCalled()

    // The server may have cancelled the old one before the answer was lost
    vi.mocked(server.newSharedGroupInvite).mockRejectedValueOnce(new Error('lost'))
    await user.click(button('קישור חדש במקום הזה'))
    await user.click(button('קישור חדש'))
    expect(await screen.findByText(/לא נוצר קישור/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'העתק' })).toBeNull()
    expect(getShare('g1')!.invite).toBeUndefined()

    vi.mocked(server.newSharedGroupInvite).mockResolvedValue(NEW_LINK)
    await user.click(button('נסה שוב'))
    expect(await screen.findByRole('button', { name: 'העתק' })).toBeTruthy()
    expect(getShare('g1')!.invite).toBe(NEW_LINK)
  })

  it('on a phone that is out, says how to get back and makes no link', async () => {
    share({ out: true })
    const user = open('/group/g1/edit')
    await user.click(button(/^השיתוף נותק/))
    expect(screen.getByText(/בקש קישור חדש ממי שבקבוצה/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /קישור/ })).toBeNull()
  })

  it('on a copy from the backup, asks for a link, or shares anew after a question', async () => {
    upsertGroup({ ...group, shared: true })
    const user = open('/group/g1/edit')
    await user.click(button(/^הקבוצה הזו משותפת/))
    expect(screen.queryByRole('button', { name: 'יצירת קישור' })).toBeNull()
    await user.click(button('אין ממי לבקש?'))
    expect(server.createSharedGroup).not.toHaveBeenCalled()
    await user.click(button('שיתוף מחדש'))
    expect(await screen.findByRole('button', { name: 'העתק' })).toBeTruthy()
    expect(getGroups()[0].shared).toBeUndefined()
  })
})

describe('the join screen', () => {
  const join = vi.mocked(server.joinSharedGroupByInvite)

  it('uses the link only on a tap, then opens the group with the link gone', async () => {
    join.mockResolvedValue({
      status: 'joined',
      shareId: 's'.repeat(43),
      groupId: 'g9',
      rev: 1,
      full: true,
      people: ['noam', 'dana'],
      items: [{ key: 'group', value: { name: 'צוות', createdAt: '' } }],
    })
    const user = open(`/join-group#${LINK}`)
    await settle()
    expect(join).not.toHaveBeenCalled()
    await user.click(button('הצטרפות לקבוצה'))
    await settle()
    expect(address()).toBe('/group/g9/edit')
    expect(screen.getByDisplayValue('צוות')).toBeTruthy()
    expect(button(/משותפת עם noam/)).toBeTruthy()
  })

  it.each([
    ['used', /מישהו אחר כבר הצטרף/],
    ['cancelled', /הקישור הזה בוטל/],
    ['notFound', /לא פותח אף קבוצה/],
  ] as const)('says that the link is %s, with the way home', async (status, text) => {
    join.mockResolvedValue({ status })
    const user = open(`/join-group#${LINK}`)
    await user.click(button('הצטרפות לקבוצה'))
    expect(await screen.findByText(text)).toBeTruthy()
    await user.click(button('לדף הבית'))
    expect(address()).toBe('/')
    expect(getGroups()).toHaveLength(1)
  })

  it('keeps the link for another try when there is no answer', async () => {
    join.mockRejectedValue(new Error('no answer'))
    const user = open(`/join-group#${LINK}`)
    await user.click(button('הצטרפות לקבוצה'))
    expect(await screen.findByText(/עוד לא הצטרפת/)).toBeTruthy()
    await user.click(button('נסה שוב'))
    expect(join).toHaveBeenCalledTimes(2)
    expect(address()).toBe(`/join-group#${LINK}`)
  })

  it('points to the installed app in a Safari tab alone', () => {
    Object.defineProperty(navigator, 'standalone', { value: false, configurable: true })
    open(`/join-group#${LINK}`)
    expect(screen.getByText(/האפליקציה כבר במסך הבית שלך/)).toBeTruthy()
  })
})

describe('deleting a group', () => {
  async function askToDelete() {
    const user = open('/')
    await user.click(button('מחיקה'))
    const dialog = within(screen.getByRole('dialog'))
    return {
      user,
      dialog,
      confirm: () => user.click(dialog.getByRole('button', { name: 'מחיקה' })),
    }
  }

  it('that is shared says who keeps it, and tells the server', async () => {
    share()
    const { dialog, confirm } = await askToDelete()
    expect(dialog.getByText(/רק מהטלפון הזה, ותישאר אצל noam\./)).toBeTruthy()
    await confirm()
    await settle()
    expect(server.leaveSharedGroupOnServer).toHaveBeenCalledOnce()
    expect(getGroups()).toEqual([])
    expect(getShare('g1')).toBeUndefined()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('that is shared goes with no answer too, and never comes back', async () => {
    share()
    vi.mocked(server.leaveSharedGroupOnServer).mockRejectedValue(new Error('no answer'))
    const { confirm } = await askToDelete()
    await confirm()
    expect(getGroups()).toEqual([])
    expect(screen.queryByRole('dialog')).toBeNull()
    await settle()
    expect(getGroups()).toEqual([])
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('that nobody joined yet says what becomes of its link, and when', async () => {
    share({ people: ['dana'], invite: LINK })
    const { dialog } = await askToDelete()
    expect(dialog.getByText(/הקישור ששלחת יפסיק לעבוד\./)).toBeTruthy()
    vi.mocked(server.syncSharedGroup).mockRejectedValue(new Error('no answer'))
    await act(() => syncShare('g1'))
    expect(dialog.getByText(/הקישור ששלחת יפסיק לעבוד כשהחיבור יחזור\./)).toBeTruthy()
  })

  it('with a link, says so also when the connection was lost since the last answer', async () => {
    share({ people: ['dana'], invite: LINK })
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const { dialog } = await askToDelete()
    expect(dialog.getByText(/הקישור ששלחת יפסיק לעבוד כשהחיבור יחזור\./)).toBeTruthy()
    onLine.mockRestore()
  })

  it('that is not shared asks the server for nothing', async () => {
    const { dialog, confirm } = await askToDelete()
    expect(dialog.getByText('למחוק את "מחלקה"?')).toBeTruthy()
    await confirm()
    expect(getGroups()).toEqual([])
    expect(server.leaveSharedGroupOnServer).not.toHaveBeenCalled()
  })
})

describe('resetting the statistics', () => {
  beforeEach(() => {
    const list = {
      id: 'l1',
      name: 'סבב',
      groupId: 'g1',
      createdAt: '2026-01-01T10:00:00.000Z',
      date: '2026-01-01',
      stations: [
        {
          stationConfigId: 'st',
          stationName: 'שער',
          stationType: 'time-based' as const,
          participants: [
            {
              name: 'אבי',
              startTime: '10:00',
              endTime: '11:00',
              date: '2026-01-01',
              durationMinutes: 60,
            },
          ],
        },
      ],
      unevenDistributionMode: 'equal-duration' as const,
    }
    upsertSchedule(list)
    recordScheduleShifts(list)
  })

  it('says whose hours go with a shared group', async () => {
    share()
    const user = open('/statistics')
    await user.click(button('איפוס כל הסטטיסטיקות'))
    expect(screen.getByText(/השעות של "מחלקה" יימחקו גם אצל כל מי שאיתך בקבוצה/)).toBeTruthy()
    await user.click(button('איפוס'))
    expect(getStatistics().participants).toEqual({})
  })

  it('asks as always when nobody else has the group', async () => {
    share({ people: ['dana'] })
    const user = open('/statistics')
    await user.click(button('איפוס כל הסטטיסטיקות'))
    expect(screen.getByText('למחוק את כל הסטטיסטיקות?')).toBeTruthy()
  })
})
