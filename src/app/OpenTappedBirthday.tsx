import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { mayLoseWork, tappedPath } from '../features/birthday-push/logic/tap'
import ConfirmDialog from '../shared/ui/ConfirmDialog'

/** Opens what a birthday notification leads to when it is tapped while the app is open; asks first if that may lose work. */
export default function OpenTappedBirthday() {
  const navigate = useNavigate()
  const [askedPath, setAskedPath] = useState<string | null>(null)

  useEffect(() => {
    function onMessage({ data }: MessageEvent) {
      const path = tappedPath(data)
      if (path === null) return
      if (mayLoseWork(window.location.pathname)) setAskedPath(path)
      else navigate(path)
    }
    const worker = navigator.serviceWorker // missing in some browsers
    worker?.addEventListener('message', onMessage)
    return () => worker?.removeEventListener('message', onMessage)
  }, [navigate])

  if (askedPath === null) return null
  return (
    <ConfirmDialog
      message="לעבור ליום ההולדת? מה שעוד לא נשמר במסך הזה יימחק."
      confirmLabel="מעבר"
      confirmVariant="primary"
      onConfirm={() => {
        setAskedPath(null)
        navigate(askedPath)
      }}
      onCancel={() => setAskedPath(null)}
    />
  )
}
