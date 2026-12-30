import { useId, useRef } from 'react'
import { Plus, X } from 'lucide-react'
import { addHabit, findHabit } from '../logic/details'
import { inputClass } from '../../../shared/ui/Field'
import IconButton from '../../../shared/ui/IconButton'
import { cn } from '../../../shared/ui/cn'
import { flash } from '../../../shared/ui/motion'

interface Props {
  habits: string[]
  /** What is typed and not added yet; the form holds it, so finishing never loses it. */
  text: string
  onChange: (habits: string[], text: string) => void
}

/** Habits typed one at a time, each a chip that its ✕ removes. */
export default function HabitsField({ habits, text, onChange }: Props) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const chipsRef = useRef<HTMLUListElement>(null)

  function add() {
    // Keeps the keyboard open for the next habit
    inputRef.current?.focus()
    if (!text.trim()) return
    const already = chipsRef.current?.children[findHabit(habits, text)]
    if (already) flash(already)
    onChange(addHabit(habits, text), '')
  }

  return (
    <div>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-fg">
        הרגלים
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          enterKeyHint="done"
          value={text}
          onChange={(e) => onChange(habits, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add()
          }}
          placeholder="כתיבת הרגל…"
          className={cn(inputClass, 'pl-12')}
        />
        <IconButton
          icon={Plus}
          label="הוספת הרגל"
          onClick={add}
          className="absolute left-0 top-0 !text-accent-text"
        />
      </div>
      {habits.length > 0 && (
        <ul ref={chipsRef} className="mt-2 flex flex-wrap gap-2">
          {habits.map((habit) => (
            <li
              key={habit}
              className="animate-fadein flex max-w-full items-center rounded-full bg-accent-soft ps-4 text-base text-accent-text"
            >
              <span className="min-w-0 py-1 [overflow-wrap:anywhere]">{habit}</span>
              <IconButton
                icon={X}
                label={`הסרת ההרגל ${habit}`}
                onClick={() =>
                  onChange(
                    habits.filter((h) => h !== habit),
                    text,
                  )
                }
                className="rounded-full !text-accent-text"
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
