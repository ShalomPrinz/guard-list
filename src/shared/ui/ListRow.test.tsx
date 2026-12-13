import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Trash2 } from 'lucide-react'
import ListRow, { List } from './ListRow'
import IconButton from './IconButton'

describe('ListRow', () => {
  it('opens on its main button and keeps actions as separate buttons', async () => {
    const onOpen = vi.fn()
    const onDelete = vi.fn()
    render(
      <List>
        <ListRow
          title="צוות"
          subtitle="3 חברים"
          onClick={onOpen}
          actions={<IconButton icon={Trash2} label="מחיקה" onClick={onDelete} />}
        />
      </List>,
    )
    const row = screen.getByRole('listitem')
    await userEvent.click(within(row).getByRole('button', { name: 'מחיקה' }))
    expect(onDelete).toHaveBeenCalledOnce()
    expect(onOpen).not.toHaveBeenCalled()

    await userEvent.click(screen.getByText('צוות'))
    expect(onOpen).toHaveBeenCalledOnce()
    expect(within(row).getByRole('button', { name: /צוות/ }).textContent).toContain('3 חברים')
  })

  it('renders no button without onClick', () => {
    render(
      <List>
        <ListRow title="קריאה בלבד" />
      </List>,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('קריאה בלבד')).toBeTruthy()
  })
})
