import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import StepHeader from './StepHeader'
import BottomBar from './BottomBar'
import Card from './Card'

describe('StepHeader', () => {
  it('shows the step count, a progress bar and the title as a heading', () => {
    render(<StepHeader title="בחירת עמדות" step={2} total={4} subtitle="הסבר" />)
    expect(screen.getByText('שלב 2 מתוך 4')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'בחירת עמדות' })).toBeTruthy()
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('2')
    expect(bar.getAttribute('aria-valuemax')).toBe('4')
    expect((bar.firstChild as HTMLElement).style.width).toBe('50%')
  })
})

describe('BottomBar', () => {
  it('renders its actions in a fixed bar after a spacer', () => {
    const { container } = render(
      <BottomBar>
        <button>הבא</button>
      </BottomBar>,
    )
    const [spacer, bar] = Array.from(container.children) as HTMLElement[]
    expect(spacer.getAttribute('aria-hidden')).toBe('true')
    expect(bar.className).toContain('fixed')
    expect(screen.getByRole('button', { name: 'הבא' })).toBeTruthy()
  })
})

describe('Card', () => {
  it('passes its props through and keeps extra classes', () => {
    render(
      <Card className="mt-2" data-testid="c">
        תוכן
      </Card>,
    )
    const card = screen.getByTestId('c')
    expect(card.className).toContain('bg-surface')
    expect(card.className).toContain('mt-2')
  })
})
