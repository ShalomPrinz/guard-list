import { useEffect } from 'react'

let _lockCount = 0

export function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    if (_lockCount === 0) document.body.style.overflow = 'hidden'
    _lockCount++
    return () => {
      _lockCount--
      if (_lockCount === 0) document.body.style.overflow = ''
    }
  }, [active])
}
