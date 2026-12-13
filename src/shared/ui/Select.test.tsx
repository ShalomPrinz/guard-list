import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Select from './Select'
import Switch from './Switch'

describe('Select', () => {
  it('labels the native select and reports changes', () => {
    const onChange = vi.fn()
    render(
      <Select label="קבוצה" value="a" onChange={onChange}>
        <option value="a">א</option>
        <option value="b">ב</option>
      </Select>,
    )
    const select = screen.getByLabelText('קבוצה') as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'b' } })
    expect(onChange).toHaveBeenCalled()
  })
})

describe('Switch', () => {
  it('is a named switch that toggles its checked state', () => {
    const onChange = vi.fn()
    render(<Switch label="שמור לאוסף" checked={false} onChange={onChange} />)
    const sw = screen.getByRole('switch', { name: 'שמור לאוסף' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sw)
    expect(onChange).toHaveBeenCalledWith(true)
  })
})
