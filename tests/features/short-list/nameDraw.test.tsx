import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import HomeScreen from '@/app/HomeScreen'
import { WizardProvider } from '@/features/schedule/WizardContext'
import ResultScreen from '@/features/schedule/screens/ResultScreen'
import { getSchedules, upsertSchedule } from '@/features/schedule/storage/schedules'
import { deleteGroup, upsertGroup } from '@/features/groups/storage/groups'
import { ShortListWizardProvider } from '@/features/short-list/ShortListWizardContext'
import NameDrawScreen from '@/features/short-list/screens/NameDrawScreen'
import ShortListStep2 from '@/features/short-list/screens/ShortListStep2'
import { getStatistics } from '@/features/statistics/storage/statistics'
import type { Group, Schedule } from '@/shared/types'

const base = ['אבי', 'בני', 'גדי', 'דני', 'הדס']

function makeGroup(id: string, names: string[], home: string[] = []): Group {
  const member = (availability: 'base' | 'home') => (name: string) => ({
    id: `${id}-${name}`,
    name,
    availability,
    role: 'warrior' as const,
  })
  return {
    id,
    name: `קבוצה ${id}`,
    members: [...names.map(member('base')), ...home.map(member('home'))],
    createdAt: '2026-01-01T10:00:00.000Z',
  }
}

function savedList(id: string, stations: Record<string, string[]>, minutes = 25): Schedule {
  return {
    id,
    name: 'ישנה',
    groupId: 'g1',
    createdAt: '2026-01-01T10:00:00.000Z',
    date: '2026-01-01',
    createdFromShortList: true,
    stations: Object.entries(stations).map(([stationName, names], i) => ({
      stationConfigId: `st${i}`,
      stationName,
      stationType: 'time-based',
      participants: names.map((name) => ({
        name,
        startTime: '14:00',
        endTime: '14:25',
        date: '2026-01-01',
        durationMinutes: minutes,
      })),
    })),
    unevenDistributionMode: 'equal-duration',
  }
}

function renderApp(path = '/short-list/step1/g1') {
  render(
    <ShortListWizardProvider>
      <WizardProvider>
        <MemoryRouter initialEntries={[path]}>
          <Link to="/">בית</Link>
          <Link to="/schedule/old/result">ישנה</Link>
          <Routes>
            <Route path="/" element={<HomeScreen />} />
            <Route path="/short-list/step1/:groupId" element={<NameDrawScreen />} />
            <Route path="/short-list/step2" element={<ShortListStep2 />} />
            <Route path="/schedule/:scheduleId/result" element={<ResultScreen />} />
            <Route path="/fallback" element={<p>fallback</p>} />
          </Routes>
        </MemoryRouter>
      </WizardProvider>
    </ShortListWizardProvider>,
  )
  return userEvent.setup()
}

type User = ReturnType<typeof userEvent.setup>
const tap = (user: User, name: string) => user.click(screen.getByRole('button', { name }))
const drawn = () => screen.queryAllByRole('listitem').map((row) => row.textContent)
const count = () => screen.getByLabelText<HTMLInputElement>(/^מספר לוחמים/)
const setCount = (value: string) => fireEvent.change(count(), { target: { value } })
const post = () => screen.getByLabelText<HTMLInputElement>('עמדה / אחריות')
const minutes = () => screen.getByLabelText<HTMLInputElement>('זמן שמירה לחייל (דקות)')
const setMinutes = (value: string) => fireEvent.change(minutes(), { target: { value } })
const guards = (schedule: Schedule) =>
  schedule.stations.map((st) => st.participants.map((p) => p.name))

async function create(user: User) {
  await tap(user, 'רשימת שמירה')
  await tap(user, 'צור רשימה')
  await screen.findByRole('button', { name: 'חזרה לעריכה' })
}

beforeEach(() => {
  upsertGroup(makeGroup('g1', base, ['ורד']))
})

describe('drawing names', () => {
  it('shows a drawn name at once, and keeps the ones drawn as the number changes', async () => {
    const user = renderApp()
    expect(drawn()).toHaveLength(1)
    await tap(user, 'עוד לוחם')
    await tap(user, 'עוד לוחם')
    const three = drawn()
    expect(new Set(three).size).toBe(3)
    three.forEach((name) => expect(base).toContain(name))

    await tap(user, 'לוחם אחד פחות')
    expect(drawn()).toEqual(three.slice(0, 2))
    setCount('4')
    expect(drawn().slice(0, 3)).toEqual(three)
  })

  it('draws no more than there are at base, and says so', async () => {
    const user = renderApp()
    setCount('12')
    expect(count().value).toBe('5')
    expect([...drawn()].sort()).toEqual(base)
    expect(screen.getByText('יש רק 5 זמינים')).toBeTruthy()

    await tap(user, 'לוחם אחד פחות')
    expect(screen.queryByText(/יש רק/)).toBeNull()
  })

  it('keeps the names while the number is being retyped', () => {
    renderApp()
    setCount('3')
    const names = drawn()
    setCount('')
    expect(count().value).toBe('')
    expect(drawn()).toEqual(names)
    fireEvent.blur(count())
    expect(count().value).toBe('3')
  })

  it('draws again from everyone at base', async () => {
    const user = renderApp()
    setCount('2')
    const random = vi.spyOn(Math, 'random')
    random.mockReturnValue(0)
    await tap(user, 'הגרלה מחדש')
    const first = drawn()
    random.mockReturnValue(0.99)
    await tap(user, 'הגרלה מחדש')
    expect(drawn()).toHaveLength(2)
    expect(drawn()).not.toEqual(first)
    random.mockRestore()
  })

  it('draws from another group as soon as it is picked', async () => {
    upsertGroup(makeGroup('g2', ['טל', 'יעל']))
    const user = renderApp()
    setCount('4')
    await user.selectOptions(screen.getByLabelText('קבוצה'), 'g2')
    expect([...drawn()].sort()).toEqual(['טל', 'יעל'])
    expect(count().value).toBe('2')
  })

  it('has nothing to send or to go on with when everyone is home', () => {
    upsertGroup(makeGroup('g1', [], base))
    renderApp()
    expect(screen.getByText(/כל חברי הקבוצה מסומנים/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'שלח בוואצאפ' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'רשימת שמירה' })).toHaveProperty('disabled', true)
  })
})

describe('sending the names', () => {
  it('sends the post and the names alone, and saves nothing', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const user = renderApp()
    await user.type(post(), 'ניקיון')
    setCount('2')
    await tap(user, 'שלח בוואצאפ')
    const text = new URL(String(open.mock.calls[0][0])).searchParams.get('text')
    expect(text).toBe(['📍 ניקיון', ...drawn()].join('\n'))
    expect(getSchedules()).toEqual([])
    expect(getStatistics().participants).toEqual({})
    open.mockRestore()
  })
})

describe('going on to a guard list', () => {
  it('gives the same names, in the same order, their hours', async () => {
    const user = renderApp()
    await user.type(post(), 'ש.ג')
    setCount('3')
    const names = drawn()
    await tap(user, 'רשימת שמירה')
    expect(screen.getByText(names.join(', '))).toBeTruthy()
    fireEvent.change(screen.getByRole('textbox', { name: 'דקות' }), { target: { value: '30' } })
    fireEvent.blur(screen.getByRole('textbox', { name: 'דקות' }))
    setMinutes('45')
    expect(screen.getByText('הרשימה תסתיים ב-16:45')).toBeTruthy()
    await tap(user, 'צור רשימה')

    const [schedule] = getSchedules()
    expect(schedule).toMatchObject({ name: 'רשימת שמירה', createdFromShortList: true })
    expect(schedule.stations[0].stationName).toBe('ש.ג')
    expect(guards(schedule)).toEqual([names])
    expect(schedule.stations[0].participants[0].startTime).toBe('14:30')
    for (const name of names)
      expect(getStatistics().participants[name!]).toMatchObject({
        totalShifts: 1,
        totalMinutes: 45,
      })
  })

  it('asks for the minutes when they are missing', async () => {
    const user = renderApp()
    await tap(user, 'רשימת שמירה')
    setMinutes('')
    await tap(user, 'צור רשימה')
    expect(screen.getByText('יש להזין זמן שמירה תקין (לפחות דקה אחת)')).toBeTruthy()
    expect(getSchedules()).toEqual([])
  })

  it('goes back a page at a time with everything kept, then home', async () => {
    const user = renderApp()
    await user.type(post(), 'ש.ג')
    setCount('3')
    const names = drawn()
    await tap(user, 'רשימת שמירה')
    setMinutes('45')
    await tap(user, 'חזרה')
    expect(drawn()).toEqual(names)
    expect(post().value).toBe('ש.ג')
    await tap(user, 'רשימת שמירה')
    expect(minutes().value).toBe('45')
    await tap(user, 'חזרה')
    await tap(user, 'חזרה')
    expect(screen.getByText('קבוצות שמורות')).toBeTruthy()
  })

  it('leaves the second page without a draw', () => {
    renderApp('/short-list/step2')
    expect(screen.getByText('fallback')).toBeTruthy()
  })
})

describe('editing a list', () => {
  it('replaces the list with the same people and its new name', async () => {
    const user = renderApp()
    setCount('3')
    await create(user)
    const before = guards(getSchedules()[0])
    await user.click(screen.getByTitle('לחץ לשינוי שם'))
    await user.clear(screen.getByLabelText('שם הסבב'))
    await user.keyboard('סבב לילה{Enter}')

    await tap(user, 'חזרה לעריכה')
    setMinutes('45')
    await tap(user, 'חזרה')
    await create(user)
    expect(getSchedules()).toHaveLength(1)
    expect(getSchedules()[0].name).toBe('סבב לילה')
    expect(getSchedules()[0].stations[0].participants[0].durationMinutes).toBe(45)
    expect(guards(getSchedules()[0])).toEqual(before)
  })

  it('makes another list from Home', async () => {
    const user = renderApp()
    await create(user)
    await user.click(screen.getByRole('link', { name: 'בית' }))
    await tap(user, 'הגרלת שמות')
    await create(user)
    expect(getSchedules()).toHaveLength(2)
  })

  it('opens the list on screen, not one left in an older session', async () => {
    upsertSchedule(savedList('old', { 'ש.ג': ['גדי', 'אבי'] }))
    const user = renderApp()
    await create(user)
    await user.click(screen.getByRole('link', { name: 'ישנה' }))
    await tap(user, 'חזרה לעריכה')
    expect(minutes().value).toBe('25')
    expect(screen.getByText('גדי, אבי')).toBeTruthy()
  })

  it('keeps every station of a list saved with several, and who guards there', async () => {
    const stations = { 'ש.ג': ['גדי', 'ורד'], סיור: ['אבי', 'הדס'] }
    upsertSchedule(savedList('old', stations))
    const user = renderApp('/schedule/old/result')
    await tap(user, 'חזרה לעריכה')
    setMinutes('30')
    await tap(user, 'חזרה')
    expect(screen.getByDisplayValue('ש.ג')).toBeTruthy()
    expect(screen.getByDisplayValue('סיור')).toBeTruthy()
    expect(drawn()).toEqual(['גדי', 'ורד', 'אבי', 'הדס'])

    await create(user)
    expect(getSchedules()).toHaveLength(1)
    expect(guards(getSchedules()[0])).toEqual(Object.values(stations))
    expect(getSchedules()[0].stations[1].participants[1].startTime).toBe('14:30')
  })

  it('edits a list whose group was deleted', async () => {
    upsertSchedule(savedList('old', { 'ש.ג': ['גדי', 'אבי'] }))
    upsertGroup(makeGroup('g2', ['טל']))
    deleteGroup('g1')
    const user = renderApp('/schedule/old/result')
    await tap(user, 'חזרה לעריכה')
    await tap(user, 'חזרה')
    expect(screen.getByLabelText('קבוצה')).toHaveProperty('value', '')
    await create(user)
    expect(guards(getSchedules()[0])).toEqual([['גדי', 'אבי']])
  })

  it('is refused once everyone in the group is home', async () => {
    upsertSchedule(savedList('old', { 'ש.ג': ['גדי'] }))
    upsertGroup(makeGroup('g1', [], base))
    const user = renderApp('/schedule/old/result')
    await tap(user, 'חזרה לעריכה')
    await tap(user, 'צור רשימה')
    expect(screen.getByRole('alert').textContent).toContain('כל חברי הקבוצה מסומנים')
  })
})
