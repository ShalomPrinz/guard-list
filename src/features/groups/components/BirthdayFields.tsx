import { inputClass } from '../../../shared/ui/Field'
import Select from '../../../shared/ui/Select'
import { cn } from '../../../shared/ui/cn'
import { MONTHS, daysInMonth, type BirthdayDraft } from '../logic/details'

interface Props {
  value: BirthdayDraft
  error?: string
  onChange: (value: BirthdayDraft) => void
}

/** Day and month pickers with a typed year: a native date input can't go without the year. */
export default function BirthdayFields({ value, error, onChange }: Props) {
  const days = daysInMonth(Number(value.month) || 1)

  function pickMonth(month: string) {
    const fits = !month || Number(value.day) <= daysInMonth(Number(month))
    onChange({ ...value, month, day: fits ? value.day : '' })
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-fg">
        יום הולדת <span className="font-normal text-fg-muted">(אפשר בלי שנה)</span>
      </legend>
      <div className="flex gap-2">
        <Select
          label="יום"
          hideLabel
          className="min-w-0 flex-[4]"
          value={value.day}
          onChange={(e) => onChange({ ...value, day: e.target.value })}
        >
          <option value="">יום</option>
          {Array.from({ length: days }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </Select>
        <Select
          label="חודש"
          hideLabel
          className="min-w-0 flex-[6]"
          value={value.month}
          onChange={(e) => pickMonth(e.target.value)}
        >
          <option value="">חודש</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </Select>
        <input
          type="text"
          inputMode="numeric"
          maxLength={4}
          aria-label="שנת לידה"
          placeholder="שנה"
          value={value.year}
          onChange={(e) => onChange({ ...value, year: e.target.value.replace(/\D/g, '') })}
          className={cn(inputClass, 'min-w-0 flex-[4]')}
        />
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-danger-text">
          {error}
        </p>
      )}
    </fieldset>
  )
}
