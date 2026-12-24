import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import HomeScreen from '@/app/HomeScreen'
import { getGroups, upsertGroup } from '@/features/groups/storage/groups'
import { getSchedules, upsertSchedule } from '@/features/schedule/storage/schedules'

const LATEST = 'לוח השמירה האחרון'
const EARLIER = 'לוחות שמירה קודמים'

/** Animations that started and wait for the test to end them; jsdom has none of its own. */
let playing: { el: Element; animation: { onfinish?: () => void; cancel: () => void } }[] = []

function finishAnimations() {
  const ended = playing
  playing = []
  act(() => ended.forEach(({ animation }) => animation.onfinish?.()))
}

const section = (heading: string) =>
  within(screen.getByRole('heading', { name: heading }).closest('section')!)
const names = (heading: string) =>
  section(heading)
    .getAllByRole('listitem')
    .map((row) => row.textContent?.match(/(רשימה|צוות) \d/)?.[0])

async function deleteRow(name: string) {
  const user = userEvent.setup()
  const row = screen.getAllByText(name)[0].closest('li')!
  await user.click(within(row).getByRole('button', { name: 'מחיקה' }))
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'מחיקה', hidden: true }),
  )
  return row
}

beforeEach(() => {
  playing = []
  Element.prototype.animate = vi.fn(function (this: Element) {
    const animation = { cancel: vi.fn() }
    playing.push({ el: this, animation })
    return animation as unknown as Animation
  })
  for (const n of [1, 2]) {
    upsertGroup({ id: `g${n}`, name: `צוות ${n}`, members: [], createdAt: '2026-01-01' })
  }
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    upsertSchedule({
      id: `s${n}`,
      name: `רשימה ${n}`,
      groupId: 'g1',
      date: '2026-01-01',
      createdAt: `2026-01-0${n}T10:00:00`,
      stations: [],
      unevenDistributionMode: 'equal-duration',
    })
  }
  render(<HomeScreen />, { wrapper: MemoryRouter })
})

afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate
  vi.unstubAllGlobals()
})

describe('HomeScreen delete', () => {
  it('deletes the latest list at once, shows it leaving, then brings the next one into its place', async () => {
    const row = await deleteRow('רשימה 7')
    expect(getSchedules().map((s) => s.id)).not.toContain('s7')
    expect(screen.queryByRole('dialog')).toBeNull()

    expect(names(LATEST)).toEqual(['רשימה 7'])
    expect(row.hasAttribute('inert')).toBe(true)
    // The next list closes up below while a new one opens at the end
    expect(names(EARLIER)).toEqual(['רשימה 6', 'רשימה 5', 'רשימה 4', 'רשימה 3', 'רשימה 2'])
    expect(screen.getByRole('status').textContent).toBe('"רשימה 7" נמחק')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: LATEST }))

    finishAnimations()
    expect(names(LATEST)).toEqual(['רשימה 6'])
    expect(names(EARLIER)).toEqual(['רשימה 5', 'רשימה 4', 'רשימה 3', 'רשימה 2'])
    const latestRow = section(LATEST).getByRole('listitem')
    expect(latestRow.hasAttribute('inert')).toBe(false)
    expect(playing.some(({ el }) => el === latestRow)).toBe(true)
  })

  it('keeps an earlier list in its place until it has left', async () => {
    const row = await deleteRow('רשימה 5')
    expect(getSchedules()).toHaveLength(6)
    expect(names(EARLIER)).toEqual(['רשימה 6', 'רשימה 5', 'רשימה 4', 'רשימה 3', 'רשימה 2'])
    expect(row.hasAttribute('inert')).toBe(true)

    finishAnimations()
    expect(names(LATEST)).toEqual(['רשימה 7'])
    expect(names(EARLIER)).toEqual(['רשימה 6', 'רשימה 4', 'רשימה 3', 'רשימה 2'])
  })

  it('shows a group leaving, and the welcome state only after the last one left', async () => {
    await deleteRow('צוות 1')
    expect(names('קבוצות שמורות')).toEqual(['צוות 1', 'צוות 2'])
    finishAnimations()
    expect(names('קבוצות שמורות')).toEqual(['צוות 2'])

    await deleteRow('צוות 2')
    expect(getGroups()).toEqual([])
    expect(screen.queryByText(/ברוך הבא/)).toBeNull()
    finishAnimations()
    expect(screen.getByText(/ברוך הבא/)).toBeTruthy()
  })
})
