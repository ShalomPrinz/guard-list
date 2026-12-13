import { useNavigate } from 'react-router-dom'

export default function SharingCenterHeader() {
  const navigate = useNavigate()

  return (
    <div className="mb-6 flex items-center gap-3">
      <button
        onClick={() => navigate('/citations')}
        className="min-h-[44px] px-1 text-sm text-gray-500 dark:text-gray-400 active:text-gray-700 dark:active:text-gray-200"
      >
        ←
      </button>
      <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">מרכז השיתוף</h1>
    </div>
  )
}
