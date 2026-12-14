import { useEffect } from 'react'

export default function ErrorScreen() {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  return (
    <div
      className="animate-fadein fixed inset-0 flex cursor-pointer flex-col items-center justify-center bg-canvas px-8"
      onClick={() => {
        window.location.href = '/'
      }}
      dir="rtl"
    >
      <img src="/app-icon.png" alt="app icon" className="mb-6 h-24 w-24 rounded-2xl" />
      <p className="mb-4 text-center text-2xl font-bold text-danger-text">שגיאה!</p>
      <p className="text-center text-lg leading-relaxed text-fg">
        התקרית הזאת מדווחת ותטופל בהקדם, סליחה על הבלאגן
        <br />
        לחיצה בכל מקום במסך תחזיר אותך למסך הבית
      </p>
    </div>
  )
}
