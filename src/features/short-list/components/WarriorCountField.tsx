import { useId, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import IconButton from '../../../shared/ui/IconButton'
import { inputClass } from '../../../shared/ui/Field'
import { cn } from '../../../shared/ui/cn'

const stepClass = 'border border-line bg-surface'

/** How many to draw: a number to type between a minus and a plus, never above `max`. */
export default function WarriorCountField({
  label,
  value,
  max,
  onChange,
}: {
  label: string
  value: number
  max: number
  onChange: (count: number) => void
}) {
  const id = useId()
  // An emptied box stays empty until another number is typed or the field is left
  const [emptied, setEmptied] = useState(false)
  const [tooMany, setTooMany] = useState(false)

  function change(count: number) {
    setEmptied(!(count >= 1))
    setTooMany(count > max)
    if (count >= 1) onChange(Math.min(count, max))
  }

  return (
    <div className="mb-6 flex items-center justify-between gap-3">
      {/* The note sits beside the box, not under it, where a keyboard could hide it */}
      <div className="text-sm">
        <label htmlFor={id} className="font-medium text-fg">
          {label}
        </label>
        <p role="status" className="text-warning-text">
          {tooMany && (
            <span className="animate-fadein">
              {max === 1 ? 'יש רק אחד זמין' : `יש רק ${max} זמינים`}
            </span>
          )}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <IconButton
          icon={Minus}
          label="לוחם אחד פחות"
          className={stepClass}
          disabled={value <= 1}
          onClick={() => change(value - 1)}
        />
        <input
          id={id}
          type="number"
          inputMode="numeric"
          value={emptied ? '' : value}
          onChange={(e) => change(parseInt(e.target.value, 10))}
          onFocus={(e) => e.target.select()}
          onBlur={() => setEmptied(false)}
          className={cn(inputClass, '!w-16 text-center font-semibold')}
        />
        <IconButton
          icon={Plus}
          label="עוד לוחם"
          className={stepClass}
          onClick={() => change(value + 1)}
        />
      </div>
    </div>
  )
}
