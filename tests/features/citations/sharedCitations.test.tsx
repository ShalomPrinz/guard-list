// The citations page as a place to share: its two tabs, the share sheet and the server's answers.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/services/sharing', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createSharedCollection: vi.fn(),
  joinSharedCollection: vi.fn(),
  leaveSharedCollection: vi.fn(),
  migrateSharingGroup: vi.fn(),
  syncSharedCollection: vi.fn(),
  listLatestGuestCitations: vi.fn(),
  deleteGuestCitation: vi.fn(),
}))

import { toast } from 'react-toastify'
import * as sharing from '@/services/sharing'
import CitationsScreen from '@/features/citations/screens/CitationsScreen'
import { setLocalGroup } from '@/features/citations/storage/citationShare'
import { getCitations, saveCitations } from '@/features/citations/storage/citations'
import { getCollection, saveCollection } from '@/features/citations/storage/collection'
import { leaveCollection } from '@/features/citations/storage/collectionSync'
import type { Citation, GuestCitationSubmission } from '@/shared/types'

const TOKEN = 'a'.repeat(43)
const sync = vi.mocked(sharing.syncSharedCollection)
const inbox = vi.mocked(sharing.listLatestGuestCitations)
const noAnswer = () => Promise.reject(new Error('no answer'))

const cite = (id: string, createdByUsername: string, text = `ציטוט ${id}`): Citation => ({
  id,
  text,
  author: 'א. מחבר',
  usedInListIds: [],
  createdByUsername,
})
const mine = cite('d1', 'dana')
const theirs = cite('a1', 'avi')

function inCollection(shared: Citation[] = [theirs], syncedAt: number | null = 1) {
  saveCollection(
    { token: TOKEN, members: ['dana', 'avi'], syncedAt },
    { citations: getCitations(), shared, deletedIds: [] },
  )
}

function renderCitations(state: object | null = { tab: 'shared' }) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/citations', state }]}>
      <Routes>
        <Route path="/citations" element={<CitationsScreen />} />
        <Route path="/schedule/new/step4" element={<div>שלב 4</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  vi.resetAllMocks()
  // The last sync's status lives outside React; an empty phone resets it.
  await leaveCollection()
  localStorage.setItem('username', 'dana')
  saveCitations([mine])
  sync.mockResolvedValue({
    citations: [mine, theirs] as sharing.CollectionReply['citations'],
    members: ['dana', 'avi'],
  })
  inbox.mockResolvedValue([])
})

describe('the tabs', () => {
  it('keep the others’ citations out of "שלי" and show everyone’s in "משותף"', async () => {
    inCollection()
    renderCitations(null)
    expect(screen.getByText(mine.text)).toBeTruthy()
    expect(screen.queryByText(theirs.text)).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'משותף' }))
    expect(screen.getByText(theirs.text)).toBeTruthy()
    expect(screen.getByText(mine.text)).toBeTruthy()
    expect(screen.getByText('2 חברים באוסף')).toBeTruthy()
  })

  it('pick a shared citation for Step 4, with no sharing or adding meanwhile', async () => {
    inCollection()
    renderCitations({ selectionMode: true })
    expect(screen.queryByRole('button', { name: 'שיתוף' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'משותף' }))
    await userEvent.click(screen.getByText(theirs.text))
    expect(screen.getByText('שלב 4')).toBeTruthy()
    expect(inbox).not.toHaveBeenCalled()
  })

  it('say which own citation is too long to share, and leave it out of "משותף"', async () => {
    const long = cite('d2', 'dana', 'א'.repeat(2001))
    saveCitations([mine, long])
    inCollection()
    renderCitations(null)
    expect(screen.getAllByText('ארוך מדי לשיתוף, ולכן נשאר רק אצלך')).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'משותף' }))
    expect(screen.queryByText(long.text)).toBeNull()
  })

  it('still show copies an old group left, with no collection to share in', async () => {
    saveCitations([mine, theirs])
    renderCitations()
    expect(screen.getByText(theirs.text)).toBeTruthy()
    expect(screen.queryByText(mine.text)).toBeNull()
    expect(screen.getByRole('button', { name: 'התחל אוסף משותף' })).toBeTruthy()
  })
})

describe('starting and leaving', () => {
  it('starts a collection and opens its join link', async () => {
    vi.mocked(sharing.createSharedCollection).mockResolvedValue(TOKEN)
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    renderCitations()
    await user.click(screen.getByRole('button', { name: 'התחל אוסף משותף' }))

    const sheet = await screen.findByRole('dialog', { name: 'שיתוף ציטוטים' })
    const invite = within(sheet).getByRole('region', { name: 'הזמנה לאוסף המשותף' })
    await user.click(within(invite).getByRole('button', { name: 'העתק' }))
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/join#${TOKEN}`)
    const guests = within(sheet).getByRole('region', { name: 'טופס לאורחים' })
    await user.click(within(guests).getByRole('button', { name: 'העתק' }))
    expect(writeText).toHaveBeenLastCalledWith(`${window.location.origin}/guest/dana`)
  })

  it('says so when the server doesn’t answer, and changes nothing', async () => {
    vi.mocked(sharing.createSharedCollection).mockImplementation(noAnswer)
    renderCitations()
    await userEvent.click(screen.getByRole('button', { name: 'התחל אוסף משותף' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('אין כרגע חיבור לשרת — נסה שוב'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(getCollection()).toBeNull()
  })

  async function pressLeave() {
    await userEvent.click(screen.getByRole('button', { name: 'שיתוף' }))
    await userEvent.click(screen.getByRole('button', { name: 'עזוב את האוסף' }))
    await userEvent.click(screen.getByRole('button', { name: 'עזיבה' }))
  }

  it('leaves only once the server took it, and keeps the user’s own', async () => {
    inCollection()
    renderCitations()
    const leave = vi.mocked(sharing.leaveSharedCollection).mockImplementation(noAnswer)
    await pressLeave()
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(getCollection()).not.toBeNull()

    leave.mockResolvedValue()
    await userEvent.click(screen.getByRole('button', { name: 'עזוב את האוסף' }))
    await userEvent.click(screen.getByRole('button', { name: 'עזיבה' }))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('עזבת את האוסף המשותף'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByText(mine.text)).toBeTruthy()
    expect(getCitations()).toEqual([mine])
  })
})

describe('what the server answers', () => {
  it('shows the saved list at once and says it is updating', async () => {
    inCollection()
    let answer = () => {}
    sync.mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve({ citations: [], members: ['dana'] })
      }),
    )
    renderCitations()
    expect(screen.getByText(theirs.text)).toBeTruthy()
    expect(await screen.findByText('מתעדכן...')).toBeTruthy()
    await waitFor(() => expect(sync).toHaveBeenCalled())
    await act(async () => answer())
    await waitFor(() => expect(screen.queryByText(theirs.text)).toBeNull())
    expect(screen.getByText(/רק אתה באוסף כרגע/)).toBeTruthy()
  })

  it('says there is no answer, keeps the list, and updates on retry', async () => {
    inCollection([theirs])
    sync.mockImplementation(noAnswer)
    renderCitations()
    expect(await screen.findByText(/אין כרגע חיבור לשרת\. מוצגים/)).toBeTruthy()
    expect(screen.getByText(theirs.text)).toBeTruthy()

    const news = cite('a2', 'avi')
    sync.mockResolvedValue({
      citations: [mine, news] as sharing.CollectionReply['citations'],
      members: ['dana', 'avi'],
    })
    await userEvent.click(screen.getByRole('button', { name: 'נסה שוב' }))
    expect(await screen.findByText(news.text)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'נסה שוב' })).toBeNull()
  })

  it('shows that a retry ran, also when it fails at once', async () => {
    inCollection([theirs])
    sync.mockImplementation(noAnswer)
    renderCitations()
    const retry = await screen.findByRole('button', { name: 'נסה שוב' })
    await userEvent.click(retry)
    expect(retry.getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBeNull())
    expect(screen.getByText(/אין כרגע חיבור לשרת\. מוצגים/)).toBeTruthy()
  })

  it('never calls the collection empty before its first answer', async () => {
    saveCitations([])
    inCollection([], null)
    sync.mockImplementation(noAnswer)
    renderCitations()
    await screen.findByText(/אין כרגע חיבור לשרת/)
    expect(screen.queryByText(/האוסף עדיין ריק/)).toBeNull()

    sync.mockResolvedValue({ citations: [], members: ['dana', 'avi'] })
    await userEvent.click(screen.getByRole('button', { name: 'נסה שוב' }))
    expect(await screen.findByText(/האוסף עדיין ריק/)).toBeTruthy()
  })

  it('offers the way back to someone the server no longer lists', async () => {
    inCollection()
    sync.mockResolvedValueOnce(null)
    vi.mocked(sharing.joinSharedCollection).mockResolvedValue({
      citations: [theirs] as sharing.CollectionReply['citations'],
      members: ['avi', 'dana'],
    })
    renderCitations()
    await userEvent.click(await screen.findByRole('button', { name: 'הצטרף שוב' }))
    expect(sharing.joinSharedCollection).toHaveBeenCalledWith(TOKEN)
    await waitFor(() => expect(screen.queryByRole('button', { name: 'הצטרף שוב' })).toBeNull())
    expect(screen.getByText(theirs.text)).toBeTruthy()
  })

  it('shows an old group’s citations while it waits to move', async () => {
    setLocalGroup({ groupId: 'g1', members: ['dana', 'avi'], joinedAt: 1 })
    saveCitations([mine, theirs])
    vi.mocked(sharing.migrateSharingGroup).mockImplementation(noAnswer)
    renderCitations()
    expect(await screen.findByText(/אין כרגע חיבור לשרת/)).toBeTruthy()
    expect(screen.getByText(theirs.text)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'התחל אוסף משותף' })).toBeNull()

    vi.mocked(sharing.migrateSharingGroup).mockResolvedValue(TOKEN)
    await userEvent.click(screen.getByRole('button', { name: 'נסה שוב' }))
    expect(await screen.findByText('2 חברים באוסף')).toBeTruthy()
  })
})

describe('the guest inbox', () => {
  const sent = (id: string): GuestCitationSubmission => ({
    id,
    text: `מאורח ${id}`,
    author: 'סבתא רותי',
    submittedAt: 0,
  })

  it('waits on top of the page and accepts one, for the user', async () => {
    inbox.mockResolvedValueOnce([sent('g1'), sent('g2')]).mockResolvedValue([])
    renderCitations(null)
    await userEvent.click(await screen.findByRole('button', { name: '2 ציטוטים מאורחים מחכים לך' }))
    const dialog = screen.getByRole('dialog', { name: 'ציטוטים מאורחים' })
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'קבל' })[0])
    await userEvent.click(within(dialog).getByRole('button', { name: 'אשר' }))
    expect(getCitations()[1]).toMatchObject({
      text: 'מאורח g1',
      author: 'ס. רותי',
      createdByUsername: 'dana',
    })
    expect(sharing.deleteGuestCitation).toHaveBeenCalledWith('g1')

    await userEvent.click(within(dialog).getByRole('button', { name: 'דחה' }))
    expect(sharing.deleteGuestCitation).toHaveBeenCalledWith('g2')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByText(/מחכ(ה|ים) לך/)).toBeNull()
    expect(getCitations()).toHaveLength(2)
  })

  it('accepts all, reads what is left, and never shows an answered one again', async () => {
    const list = [sent('g3'), sent('g4')]
    // The server deletes slower than the page reads again.
    inbox.mockResolvedValueOnce(list).mockResolvedValue([...list, sent('g5')])
    renderCitations(null)
    await userEvent.click(await screen.findByRole('button', { name: /מחכים לך/ }))
    await userEvent.click(screen.getByRole('button', { name: 'קבל הכל' }))
    expect(getCitations()).toHaveLength(3)
    expect(await screen.findByText('ציטוט אחד מאורח מחכה לך')).toBeTruthy()
  })

  it('says it could not look, rather than that nothing came', async () => {
    inbox
      .mockImplementationOnce(noAnswer)
      .mockImplementationOnce(noAnswer)
      .mockResolvedValue([sent('g6')])
    renderCitations(null)
    expect(await screen.findByText(/ציטוטים שאורחים שלחו לא יופיעו/)).toBeTruthy()
    const retry = screen.getByRole('button', { name: 'נסה שוב' })
    await userEvent.click(retry)
    expect(retry.getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(retry.getAttribute('aria-busy')).toBeNull())
    await userEvent.click(screen.getByRole('button', { name: 'נסה שוב' }))
    expect(await screen.findByText('ציטוט אחד מאורח מחכה לך')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'נסה שוב' })).toBeNull()
  })
})
