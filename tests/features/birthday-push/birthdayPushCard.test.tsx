// The switch in a browser that can't, or may not, show notifications; the rest runs in e2e/birthday-push.spec.ts.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BirthdayPushCard from '@/features/birthday-push/components/BirthdayPushCard'
import { upsertGroup } from '@/features/groups/storage/groups'
import type { MemberDetails } from '@/shared/types'

const addGroup = (details?: MemberDetails) =>
  upsertGroup({
    id: 'g1',
    name: 'צוות',
    members: [{ id: 'm1', name: 'דנה', availability: 'base', details }],
    createdAt: '',
  })
const birthday = { day: 1, month: 1 }

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('BirthdayPushCard', () => {
  it('is hidden until some group has a birthday', () => {
    addGroup()
    const { container } = render(<BirthdayPushCard />)
    expect(container.childElementCount).toBe(0)
  })

  it('says so in a browser with no notifications, and offers no switch', () => {
    addGroup({ birthday })
    render(<BirthdayPushCard />)
    expect(screen.getByText(/הדפדפן הזה לא תומך בהתראות/)).toBeTruthy()
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('stays off and says why when the question is closed with no answer', async () => {
    addGroup({ birthday })
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: {} })
    vi.stubGlobal('PushManager', class {})
    vi.stubGlobal('Notification', {
      permission: 'default',
      requestPermission: () => Promise.resolve('default'),
    })
    render(<BirthdayPushCard />)
    await userEvent.click(screen.getByRole('switch', { name: 'התראות על ימי הולדת' }))
    expect(screen.getByText('מפעיל...')).toBeTruthy()
    expect((await screen.findByRole('alert')).textContent).toContain('כי הן לא אושרו')
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
  })
})
