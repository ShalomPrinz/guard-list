/**
 * Tests for the 24-hour cloud backup suspension after data removal.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { WizardProvider } from '@/features/schedule/WizardContext'
import Header from '@/app/Header'
import { createLocalStorageMock } from '@/shared/testing/localStorageMock'
import * as cloudStorage from '@/services/cloudStorage'
import * as syncFromCloudModule from '@/services/syncFromCloud'

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('@/services/cloudStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/cloudStorage')>()
  return {
    ...actual,
    kvClearUserData: vi.fn().mockResolvedValue(true),
    kvDel: vi.fn().mockResolvedValue(true),
    kvGetNoBackup: vi.fn().mockResolvedValue(false),
    kvGetBackupSuspension: vi.fn().mockResolvedValue(null),
    kvSetBackupSuspension: vi.fn().mockResolvedValue(undefined),
    kvClearBackupSuspension: vi.fn().mockResolvedValue(undefined),
  }
})

vi.mock('@/services/syncFromCloud', () => ({
  syncFromCloud: vi.fn().mockResolvedValue(true),
  pushLocalToCloud: vi.fn().mockResolvedValue([]),
}))

// ─── Helpers ─────────────────────────────────────────────────────────────────

function renderHeader() {
  return render(
    <WizardProvider>
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    </WizardProvider>,
  )
}

async function openBackupModal(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('גיבוי ענן'))
  await screen.findByRole('dialog')
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

beforeEach(() => {
  const mock = createLocalStorageMock()
  mock.setItem('username', 'testuser')
  vi.stubGlobal('localStorage', mock)
  vi.mocked(cloudStorage.kvClearUserData).mockClear()
  vi.mocked(cloudStorage.kvDel).mockClear()
  vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(null)
  vi.mocked(cloudStorage.kvSetBackupSuspension).mockClear()
  vi.mocked(cloudStorage.kvClearBackupSuspension).mockClear()
  vi.mocked(syncFromCloudModule.syncFromCloud).mockClear()
  vi.mocked(syncFromCloudModule.pushLocalToCloud).mockClear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Cloud Backup Suspension', () => {
  it('calls kvSetBackupSuspension with a timestamp ~24h from now after handleRemoveBackup', async () => {
    const user = userEvent.setup()
    renderHeader()
    await openBackupModal(user)
    await user.click(screen.getByText('הסר גיבוי'))
    await user.click(screen.getByText('מחיקה'))

    await waitFor(() => {
      expect(vi.mocked(cloudStorage.kvSetBackupSuspension)).toHaveBeenCalledOnce()
    })
    const [until] = vi.mocked(cloudStorage.kvSetBackupSuspension).mock.calls[0]
    const expectedUntil = Date.now() + 24 * 60 * 60 * 1000
    expect(until).toBeGreaterThan(expectedUntil - 5000)
    expect(until).toBeLessThan(expectedUntil + 5000)
  })

  it('disables "חדש גיבוי" and shows suspension message when KV returns a future timestamp', async () => {
    const user = userEvent.setup()
    const futureTs = Date.now() + 12 * 60 * 60 * 1000 // 12 hours from now
    vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(futureTs)
    localStorage.setItem('noBackup', '1')

    renderHeader()
    await openBackupModal(user)

    // Button should be disabled
    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', true)
    })
    // Suspension message should be visible
    expect(screen.getByText(/גיבוי מושהה/)).toBeTruthy()
    expect(screen.getByText(/שעות/)).toBeTruthy()
  })

  it('enables "חדש גיבוי" and shows no suspension message when KV returns null', async () => {
    const user = userEvent.setup()
    vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(null)
    localStorage.setItem('noBackup', '1')

    renderHeader()
    await openBackupModal(user)

    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', false)
    })
    expect(screen.queryByText(/גיבוי מושהה/)).toBeNull()
  })

  it('"הסר גיבוי" is never blocked regardless of suspension state', async () => {
    const user = userEvent.setup()
    const futureTs = Date.now() + 12 * 60 * 60 * 1000
    vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(futureTs)
    // noBackup not set — backup is active, suspension shouldn't block removal

    renderHeader()
    await openBackupModal(user)

    const removeButton = screen.getByText('הסר גיבוי').closest('button')
    expect(removeButton).toHaveProperty('disabled', false)
    await user.click(screen.getByText('הסר גיבוי'))
    // ConfirmDialog should appear with updated message
    expect(
      screen.getByText(
        'למחוק את כל הנתונים מהענן? הנתונים יישארו במכשיר זה בלבד, והגיבוי יהיה מושהה למשך 24 שעות.',
      ),
    ).toBeTruthy()
    await user.click(screen.getByText('מחיקה'))
    await waitFor(() => {
      expect(vi.mocked(cloudStorage.kvClearUserData)).toHaveBeenCalledOnce()
    })
  })

  it('calls kvClearBackupSuspension after successful re-enable', async () => {
    const user = userEvent.setup()
    vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(null)
    localStorage.setItem('noBackup', '1')

    renderHeader()
    await openBackupModal(user)

    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', false)
    })

    await user.click(screen.getByText('חדש גיבוי'))
    // ConfirmDialog appears
    expect(screen.getByText('להפעיל מחדש את הגיבוי בענן? כל הנתונים בהתקן יעלו לענן.')).toBeTruthy()
    await user.click(screen.getByText('הפעל'))
    await waitFor(() => {
      expect(vi.mocked(cloudStorage.kvClearBackupSuspension)).toHaveBeenCalledOnce()
    })
  })

  it('re-enable uploads the device data right away, after the opt-out is lifted', async () => {
    const user = userEvent.setup()
    localStorage.setItem('noBackup', '1')
    let noBackupAtPush: string | null = 'unset'
    vi.mocked(syncFromCloudModule.pushLocalToCloud).mockImplementation(async () => {
      noBackupAtPush = localStorage.getItem('noBackup')
      return []
    })

    renderHeader()
    await openBackupModal(user)
    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', false)
    })
    await user.click(screen.getByText('חדש גיבוי'))
    await user.click(screen.getByText('הפעל'))

    await waitFor(() => {
      expect(vi.mocked(syncFromCloudModule.pushLocalToCloud)).toHaveBeenCalledOnce()
    })
    // kvSet skips while the flag is set, so the push must run after it is cleared.
    expect(noBackupAtPush).toBeNull()
  })

  it('SECURITY: suspension is enforced even when client Date.now() is overridden to bypass it', async () => {
    const user = userEvent.setup()
    const futureTs = Date.now() + 12 * 60 * 60 * 1000
    // Server says suspended regardless of what the client clock says
    vi.mocked(cloudStorage.kvGetBackupSuspension).mockResolvedValue(futureTs)
    // Override Date.now to be MAX_SAFE_INTEGER — in old code this would bypass the check
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Number.MAX_SAFE_INTEGER)
    localStorage.setItem('noBackup', '1')

    renderHeader()
    await openBackupModal(user)

    // Button must still be disabled — server answer wins
    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', true)
    })
    expect(screen.getByText(/גיבוי מושהה/)).toBeTruthy()
    clock.mockRestore()
  })

  it('handleReenableBackup returns early without re-enabling when KV shows active suspension', async () => {
    const user = userEvent.setup()
    const futureTs = Date.now() + 12 * 60 * 60 * 1000
    // On mount check: no suspension (so button is enabled); on click re-check: suspension active
    vi.mocked(cloudStorage.kvGetBackupSuspension)
      .mockResolvedValueOnce(null) // mount effect
      .mockResolvedValueOnce(futureTs) // guard inside handleReenableBackup
    localStorage.setItem('noBackup', '1')

    renderHeader()
    await openBackupModal(user)

    await waitFor(() => {
      expect(screen.getByText('חדש גיבוי').closest('button')).toHaveProperty('disabled', false)
    })

    await user.click(screen.getByText('חדש גיבוי'))
    await user.click(screen.getByText('הפעל'))

    // The question closes at once, so the button behind it shows the check and then the answer
    expect(screen.getByText('מחדש את הגיבוי...')).toBeTruthy()
    expect(screen.queryByText('הפעל')).toBeNull()
    expect(await screen.findByText('גיבוי מושהה — ניתן להפעיל מחדש בעוד 12 שעות')).toBeTruthy()

    // noBackup should still be set — re-enable was blocked
    expect(localStorage.getItem('noBackup')).toBe('1')
    expect(vi.mocked(cloudStorage.kvDel)).not.toHaveBeenCalledWith('prefs:noBackup')
  })
})
