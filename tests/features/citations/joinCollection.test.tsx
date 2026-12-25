// Opening a join link, up to the citations page it leads to.
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

vi.mock('react-toastify', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@/services/sharing', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  joinSharedCollection: vi.fn(),
  leaveSharedCollection: vi.fn(),
  syncSharedCollection: vi.fn(),
}))

import { toast } from 'react-toastify'
import * as sharing from '@/services/sharing'
import JoinCollectionScreen from '@/features/citations/screens/JoinCollectionScreen'
import { getCollection, saveCollection } from '@/features/citations/storage/collection'

const TOKEN = 'a'.repeat(43)
const OTHER = 'b'.repeat(43)
const join = vi.mocked(sharing.joinSharedCollection)
const reply = { citations: [], members: ['avi', 'dana'] }

function Landing() {
  const { pathname, hash, state } = useLocation()
  return <div>{`${pathname}${hash} ${JSON.stringify(state)}`}</div>
}
const landed = '/citations {"tab":"shared"}'

function openLink(hash: string) {
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[`/join${hash}`]}>
        <Routes>
          <Route path="/join" element={<JoinCollectionScreen />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </MemoryRouter>
    </StrictMode>,
  )
}

function alreadyIn(token: string) {
  saveCollection(
    { token, members: ['dana'], syncedAt: 1 },
    { citations: [], shared: [], deletedIds: [] },
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.setItem('username', 'dana')
  join.mockResolvedValue(reply)
  vi.mocked(sharing.syncSharedCollection).mockResolvedValue(reply)
  vi.mocked(sharing.leaveSharedCollection).mockResolvedValue()
})

describe('a join link', () => {
  it('joins by itself, once, and lands on the shared tab with the link gone', async () => {
    openLink(`#${TOKEN}`)
    expect(screen.getByRole('status').textContent).toContain('מצטרף לאוסף המשותף')
    expect(await screen.findByText(landed)).toBeTruthy()
    expect(join).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith('הצטרפת לאוסף המשותף')
    expect(getCollection()!.token).toBe(TOKEN)
  })

  it('just opens the collection for someone already in it', async () => {
    alreadyIn(TOKEN)
    openLink(`#${TOKEN}`)
    expect(await screen.findByText(landed)).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith('אתה כבר חבר באוסף הזה')
  })

  it.each(['', '#', '#short', `#${TOKEN}x`])('that is broken (%s) asks no server', async (hash) => {
    openLink(hash)
    expect(screen.getByText(/הקישור לא שלם/)).toBeTruthy()
    expect(join).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'לעמוד הציטוטים' }))
    expect(screen.getByText(landed)).toBeTruthy()
  })

  it('that opens nothing says so', async () => {
    join.mockResolvedValue(null)
    openLink(`#${TOKEN}`)
    expect(await screen.findByText(/לא פותח אף אוסף/)).toBeTruthy()
    expect(getCollection()).toBeNull()
  })

  it('tries again when the server didn’t answer', async () => {
    join.mockRejectedValueOnce(new Error('no answer'))
    openLink(`#${TOKEN}`)
    expect(await screen.findByText(/עוד לא הצטרפת/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'נסה שוב' }))
    expect(await screen.findByText(landed)).toBeTruthy()
  })
})

describe('a join link to another collection', () => {
  beforeEach(() => alreadyIn(OTHER))

  it('asks first, and staying changes nothing', async () => {
    openLink(`#${TOKEN}`)
    await userEvent.click(await screen.findByRole('button', { name: 'הישאר' }))
    expect(screen.getByText(landed)).toBeTruthy()
    expect(join).not.toHaveBeenCalled()
    expect(getCollection()!.token).toBe(OTHER)
  })

  it('switches on a yes', async () => {
    openLink(`#${TOKEN}`)
    await userEvent.click(await screen.findByRole('button', { name: 'עבור לאוסף החדש' }))
    await waitFor(() => expect(getCollection()!.token).toBe(TOKEN))
    expect(sharing.leaveSharedCollection).toHaveBeenCalledWith(OTHER)
    expect(await screen.findByText(landed)).toBeTruthy()
  })
})
