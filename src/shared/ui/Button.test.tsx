import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus } from 'lucide-react'
import Button from './Button'
import IconButton from './IconButton'

describe('Button', () => {
  it('is a type=button named by its text, with the icon hidden from the name', async () => {
    const onClick = vi.fn()
    render(
      <Button icon={Plus} onClick={onClick}>
        צור
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'צור' })
    expect(button.getAttribute('type')).toBe('button')
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('puts an end icon after the label without changing its name', () => {
    render(<Button iconEnd={Plus}>הבא</Button>)
    const button = screen.getByRole('button', { name: 'הבא' })
    expect(button.lastElementChild?.tagName.toLowerCase()).toBe('svg')
  })

  it('is disabled and busy while loading', async () => {
    const onClick = vi.fn()
    render(
      <Button loading onClick={onClick}>
        שמור
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'שמור' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('applies the variant, size and full width', () => {
    render(
      <Button variant="danger" size="lg" fullWidth>
        מחק
      </Button>,
    )
    const { className } = screen.getByRole('button')
    expect(className).toContain('bg-danger')
    expect(className).toContain('min-h-[52px]')
    expect(className).toContain('w-full')
  })
})

describe('IconButton', () => {
  it('is named by its label, 44px square', async () => {
    const onClick = vi.fn()
    render(<IconButton icon={Plus} label="הוסף" onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'הוסף' })
    expect(button.className).toContain('h-11 w-11')
    expect(button.textContent).toBe('')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })
})
