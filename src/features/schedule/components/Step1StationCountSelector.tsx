import { FIXED_COUNTS } from '../logic/stationForms'

interface Props {
  stationCount: number
  useCustom: boolean
  customStr: string
  onFixedCount: (n: number) => void
  onCustomOpen: () => void
  onCustomChange: (val: string) => void
}

export default function Step1StationCountSelector({
  stationCount,
  useCustom,
  customStr,
  onFixedCount,
  onCustomOpen,
  onCustomChange,
}: Props) {
  return (
    <div className="mb-6">
      <label className="mb-2 block text-sm text-gray-500 dark:text-gray-400">מספר עמדות</label>
      <div className="flex gap-2">
        {FIXED_COUNTS.map((n) => (
          <button
            key={n}
            onClick={() => onFixedCount(n)}
            className={`h-10 w-10 rounded-xl text-sm font-semibold transition-colors ${
              !useCustom && stationCount === n
                ? 'bg-blue-600 text-white'
                : 'bg-gray-200 text-gray-700 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600'
            }`}
          >
            {n}
          </button>
        ))}
        <button
          onClick={onCustomOpen}
          className={`h-10 rounded-xl px-3 text-sm font-semibold transition-colors ${
            useCustom
              ? 'bg-blue-600 text-white'
              : 'bg-gray-200 text-gray-700 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600'
          }`}
        >
          אחר..
        </button>
      </div>
      {useCustom && (
        <input
          type="number"
          min={5}
          max={10}
          value={customStr}
          onChange={(e) => onCustomChange(e.target.value)}
          placeholder="מספר עמדות"
          autoFocus
          className="mt-2 w-32 rounded-xl bg-gray-100 px-4 py-2 text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
        />
      )}
    </div>
  )
}
