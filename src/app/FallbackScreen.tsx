import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export default function FallbackScreen() {
  const navigate = useNavigate()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  return (
    <div
      className="animate-fadein fixed inset-0 flex cursor-pointer flex-col items-center justify-center bg-canvas px-8"
      onClick={() => navigate('/')}
      dir="rtl"
    >
      <img src="/app-icon.png" alt="app icon" className="mb-6 h-24 w-24 rounded-2xl" />
      <p className="text-center text-lg leading-relaxed text-fg">
        לא ברור איך הגעת לפה, בוא נחזור לדף הבית ונמשיך משם. תלחץ איפה שבא לך בשביל לחזור למסך הבית
      </p>
    </div>
  )
}
