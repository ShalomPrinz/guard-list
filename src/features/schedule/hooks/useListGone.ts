import { useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { useWhenGone } from '../../../shared/hooks/useWhenGone'

/** Leaves a list's screen, with a short notice, when someone who shares the group deletes the list. */
export function useListGone(isHere: boolean): void {
  const navigate = useNavigate()
  useWhenGone(isHere, () => {
    toast.info('לוח השמירה הזה נמחק בטלפון אחר')
    navigate('/', { replace: true })
  })
}
