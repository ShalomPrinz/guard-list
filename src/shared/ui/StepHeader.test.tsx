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

  it('renders an action beside the title', () => {
    render(<StepHeader title="סדר" step={3} total={4} action={<button>הגרלה</button>} />)
    expect(screen.getByRole('button', { name: 'הגרלה' })).toBeTruthy()
  })
})

describe('BottomBar', () => {
  it('renders its actions in a fixed bar outside the screen, which keeps a spacer', () => {
    const { container } = render(
      <BottomBar>
        <button>הבא</button>
      </BottomBar>,
    )
    expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
    // In the body, so the fade-in of the screen around it leaves its buttons still.
    const bar = screen.getByRole('button', { name: 'הבא' }).closest('[data-bottom-bar]')
    expect(bar?.className).toContain('fixed')
    expect(bar?.parentElement).toBe(document.body)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('announces an error above its actions', () => {
    render(
      <BottomBar error="יש להזין שעת סיום">
        <button>הבא</button>
      </BottomBar>,
    )
    expect(screen.getByRole('alert').textContent).toBe('יש להזין שעת סיום')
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
