import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import WhatsAppButton from './WhatsAppButton'

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/131.0.0.0 Mobile'

const button = () => screen.getByRole('button', { name: 'שלח בוואצאפ' })
const dialog = () => screen.queryByRole('dialog')
const hold = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const open = vi.fn()

function press() {
  // jsdom's pointer events carry no `isPrimary`.
  const down = new MouseEvent('pointerdown', { bubbles: true, button: 0 })
  fireEvent(button(), Object.assign(down, { isPrimary: true }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, 'open').mockImplementation(open)
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID)
})

afterEach(() => {
  act(() => vi.runAllTimers())
  vi.useRealTimers()
  vi.restoreAllMocks()
  open.mockReset()
})

describe('WhatsAppButton', () => {
  it('asks after a held press and drops the click that ends it, but not the next one', () => {
    render(<WhatsAppButton text="א" />)
    press()
    hold(499)
    expect(dialog()).toBeNull()
    hold(1)
    expect(dialog()).not.toBeNull()
    fireEvent.pointerUp(button())
    fireEvent.click(button())
    expect(open).not.toHaveBeenCalled()

    fireEvent.pointerDown(document.body)
    fireEvent.click(button())
    expect(open).toHaveBeenCalledWith('https://wa.me/?text=%D7%90', '_blank')
  })

  it("asks once when the phone's own long press comes first", () => {
    render(<WhatsAppButton text="א" />)
    press()
    hold(400)
    expect(fireEvent.contextMenu(button())).toBe(false)
    expect(dialog()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'סגור' }))
    fireEvent.pointerDown(document.body)
    fireEvent.click(screen.getByRole('button', { name: 'סגור' }))
    hold(1000)
    expect(dialog()).toBeNull()
  })

  it('does not ask after a short press, a scroll, or while disabled', () => {
    const { rerender } = render(<WhatsAppButton text="א" />)
    press()
    fireEvent.pointerUp(button())
    hold(1000)
    press()
    fireEvent.pointerCancel(button())
    hold(1000)
    rerender(<WhatsAppButton text="א" disabled />)
    press()
    hold(1000)
    expect(dialog()).toBeNull()
  })

  it('leaves a long press alone where the app cannot be chosen', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone)')
    render(<WhatsAppButton text="א" />)
    press()
    hold(1000)
    expect(fireEvent.contextMenu(button())).toBe(true)
    expect(dialog()).toBeNull()
  })
})
