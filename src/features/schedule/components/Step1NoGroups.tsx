import StepIndicator from './StepIndicator'

interface Props {
  onBack: () => void
}

export default function Step1NoGroups({ onBack }: Props) {
  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <StepIndicator current={1} total={4} />
      <p className="mb-4 text-gray-500 dark:text-gray-400">
        אין קבוצות שמורות. צור קבוצה לפני יצירת לוח שמירה.
      </p>
      <button
        onClick={onBack}
        className="w-full rounded-2xl border border-gray-300 py-3 text-sm text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
      >
        → חזרה לדף הבית
      </button>
    </div>
  )
}
