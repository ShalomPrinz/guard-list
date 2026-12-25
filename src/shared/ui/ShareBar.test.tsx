import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-toastify'
import ShareBar from './ShareBar'

vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }))

afterEach(() => vi.restoreAllMocks())

describe('ShareBar', () => {
  it('says so when the text could not be copied', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    render(<ShareBar text="טקסט" />)
    await user.click(screen.getByRole('button', { name: 'העתק' }))
    expect(toast.error).toHaveBeenCalledWith('ההעתקה נכשלה — אפשר לשלוח בוואצאפ')
    expect(screen.queryByText('הועתק!')).toBeNull()
  })
})
