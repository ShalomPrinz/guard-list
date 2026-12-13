import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SegmentedControl from './SegmentedControl'

describe('SegmentedControl', () => {
  it('marks the selected segment pressed and reports a new pick', async () => {
    const onChange = vi.fn()
    render(
      <SegmentedControl
        label="מספר עמדות"
        value={2}
        onChange={onChange}
        options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
      />,
    )
    expect(screen.getByRole('group', { name: 'מספר עמדות' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '2' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: '1' }).getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(screen.getByRole('button', { name: '3' }))
    expect(onChange).toHaveBeenCalledWith(3)
  })
})
