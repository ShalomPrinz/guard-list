/** UsernameGate: name validation, and what each server answer to a claim shows. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UsernameGate from '@/app/UsernameGate'
import { kvDeviceClaim } from '@/services/cloudStorage'
import { restoreAtLogin } from '@/services/syncFromCloud'

vi.mock('@/services/cloudStorage', () => ({
  kvDeviceClaim: vi.fn(),
}))

vi.mock('@/services/syncFromCloud', () => ({
  restoreAtLogin: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('@/features/groups/storage/groups', () => ({
  getGroups: vi.fn().mockReturnValue([]),
}))

vi.mock('@/features/schedule/storage/schedules', () => ({
  getSchedules: vi.fn().mockReturnValue([]),
}))

beforeEach(() => {
  vi.stubGlobal('crypto', { randomUUID: () => 'test-device-id' })
  localStorage.clear()
  vi.mocked(kvDeviceClaim).mockReset().mockResolvedValue('registered')
  vi.mocked(restoreAtLogin).mockClear()
})

const ERROR_MSG = 'שם משתמש חייב להכיל לפחות 2 תווים ולא לכלול את התווים: * ? [ ] ^'

describe('UsernameGate — character validation', () => {
  it('shows error for single-character username', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'a')
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('shows error for empty username', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('shows error when username contains *', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'bad*user')
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('shows error when username contains ?', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'bad?user')
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('shows error when username contains [', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    // userEvent treats '[' as a special key delimiter — use paste to inject the value
    await user.click(screen.getByPlaceholderText('שם משתמש'))
    await user.paste('bad[user')
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('shows error when username contains ^', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'bad^user')
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
  })

  it('does not show error for a valid username', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'alice')
    await user.click(screen.getByText('כניסה'))
    expect(screen.queryByText(ERROR_MSG)).toBeNull()
  })

  it('accepts valid Hebrew username without showing error', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'שלום')
    await user.click(screen.getByText('כניסה'))
    expect(screen.queryByText(ERROR_MSG)).toBeNull()
  })

  it('clears the error message when the user starts typing after a failed attempt', async () => {
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={vi.fn()} />)
    const input = screen.getByPlaceholderText('שם משתמש')
    // Trigger validation error
    await user.click(screen.getByText('כניסה'))
    expect(screen.getByText(ERROR_MSG)).toBeTruthy()
    // Typing should clear it
    await user.type(input, 'a')
    expect(screen.queryByText(ERROR_MSG)).toBeNull()
  })

  it('calls onConfirmed after successful submission', async () => {
    const onConfirmed = vi.fn()
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={onConfirmed} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), 'alice')
    await user.click(screen.getByText('כניסה'))
    // Wait for async operations to settle
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce())
  })
})

describe('UsernameGate — claiming a name', () => {
  async function enter(name = 'alice') {
    const onConfirmed = vi.fn()
    const user = userEvent.setup()
    render(<UsernameGate onConfirmed={onConfirmed} />)
    await user.type(screen.getByPlaceholderText('שם משתמש'), name)
    await user.click(screen.getByRole('button', { name: 'כניסה' }))
    return { onConfirmed, user }
  }

  it('asks before moving a name active on another device, then restores and opens', async () => {
    vi.mocked(kvDeviceClaim).mockResolvedValueOnce('movable').mockResolvedValueOnce('connected')
    const { onConfirmed, user } = await enter('Alice')
    expect(await screen.findByRole('heading', { name: 'זה שם המשתמש שלך?' })).toBeTruthy()
    expect(kvDeviceClaim).toHaveBeenLastCalledWith('alice', 'test-device-id', false)
    expect(localStorage.getItem('username')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'כן, זה השם שלי' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce())
    expect(kvDeviceClaim).toHaveBeenLastCalledWith('alice', 'test-device-id', true)
    expect(localStorage.getItem('username')).toBe('alice')
    expect(restoreAtLogin).toHaveBeenCalledOnce()
  })

  it('goes back to the name without moving it', async () => {
    vi.mocked(kvDeviceClaim).mockResolvedValue('movable')
    const { onConfirmed, user } = await enter()
    await user.click(await screen.findByRole('button', { name: 'לא, חזרה' }))
    expect(screen.getByPlaceholderText('שם משתמש')).toBeTruthy()
    expect(kvDeviceClaim).toHaveBeenCalledOnce()
    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it('blocks a name whose move was used, with no talk of the database', async () => {
    vi.mocked(kvDeviceClaim).mockResolvedValue('blocked')
    const { onConfirmed } = await enter()
    expect(await screen.findByRole('heading', { name: 'גישה נחסמה' })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Upstash|device:/)
    expect(onConfirmed).not.toHaveBeenCalled()
  })

  it('says there is no connection instead of taking the name as free, and tries again', async () => {
    vi.mocked(kvDeviceClaim).mockRejectedValueOnce(new Error('no answer'))
    const { onConfirmed, user } = await enter()
    expect((await screen.findByRole('alert')).textContent).toContain('אין כרגע חיבור לשרת')
    expect(localStorage.getItem('username')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'כניסה' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce())
  })

  it('keeps the question open when the move itself got no answer', async () => {
    vi.mocked(kvDeviceClaim)
      .mockResolvedValueOnce('movable')
      .mockRejectedValueOnce(new Error('no answer'))
      .mockResolvedValueOnce('connected')
    const { onConfirmed, user } = await enter()
    await user.click(await screen.findByRole('button', { name: 'כן, זה השם שלי' }))
    expect((await screen.findByRole('alert')).textContent).toContain('אין כרגע חיבור לשרת')
    await user.click(screen.getByRole('button', { name: 'כן, זה השם שלי' }))
    await vi.waitFor(() => expect(onConfirmed).toHaveBeenCalledOnce())
  })
})
