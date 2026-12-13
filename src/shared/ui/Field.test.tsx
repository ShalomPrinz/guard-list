import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Field from './Field'

describe('Field', () => {
  it('labels its input and passes typing through', async () => {
    const onChange = vi.fn()
    render(<Field label="שם" hint="עד 20 תווים" onChange={onChange} />)
    const input = screen.getByLabelText('שם')
    expect(input.className).toContain('text-base')
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByText('עד 20 תווים').id)
    await userEvent.type(input, 'א')
    expect(onChange).toHaveBeenCalled()
  })

  it('shows the error in place of the hint and marks the input invalid', () => {
    render(<Field label="שם" hint="רמז" error="שדה חובה" />)
    const input = screen.getByLabelText('שם')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('שדה חובה')).toBeTruthy()
    expect(screen.queryByText('רמז')).toBeNull()
  })

  it('keeps a hidden label as the accessible name', () => {
    render(<Field label="חיפוש" hideLabel />)
    expect(screen.getByText('חיפוש').className).toBe('sr-only')
    expect(screen.getByLabelText('חיפוש')).toBeTruthy()
  })
})
