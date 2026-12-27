import { useState } from 'react'
import type { RoundLimit, TimeInputMode } from '../../../shared/types'
import Card from '../../../shared/ui/Card'
import Field from '../../../shared/ui/Field'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Switch from '../../../shared/ui/Switch'
import TimePicker from '../../../shared/ui/TimePicker'
import { cn } from '../../../shared/ui/cn'
import type useRoundLimit from '../hooks/useRoundLimit'
import type { describeLimit } from '../logic/roundLimit'

/** Step 2's advanced option: a closed switch that opens to an exact end or a number of warriors. */
export default function RoundLimitFields({
  roundLimit,
  timeMode,
  note,
  invalid,
  onEdit,
}: {
  roundLimit: ReturnType<typeof useRoundLimit>
  timeMode: TimeInputMode
  /** What the choice comes to. */
  note: ReturnType<typeof describeLimit>
  invalid: boolean
  onEdit: () => void
}) {
  const { open, by } = roundLimit
  const [tapped, setTapped] = useState(false)

  return (
    <Card className="!py-2">
      <Switch
        label="סיום מדויק או מספר לוחמים"
        checked={open}
        onChange={(on) => {
          roundLimit.setOpen(on)
          setTapped(true)
          onEdit()
        }}
      />
      {open && (
        <div data-field="limit" className="flex animate-fadein flex-col gap-3 pb-2 pt-3">
          <SegmentedControl<RoundLimit['by']>
            label="מתי עוצרים"
            value={by}
            onChange={(next) => {
              roundLimit.setBy(next)
              setTapped(true)
              onEdit()
            }}
            options={[
              { value: 'hour', label: 'סיום מדויק' },
              { value: 'count', label: 'מספר לוחמים' },
            ]}
          />
          {/* In end-time mode the hour is already typed above */}
          {by === 'hour' && timeMode === 'fixed-duration' && (
            <div>
              <p className="mb-1.5 text-sm font-medium text-fg">שעת סיום</p>
              <TimePicker
                label="שעת סיום"
                value={roundLimit.stopTime}
                onChange={(v) => {
                  roundLimit.setStopTime(v)
                  onEdit()
                }}
                invalid={invalid}
              />
            </div>
          )}
          {by === 'count' && (
            <Field
              label="כמה לוחמים שומרים"
              type="number"
              inputMode="numeric"
              min={1}
              value={roundLimit.count}
              onChange={(e) => {
                roundLimit.setCount(e.target.value)
                onEdit()
              }}
              placeholder="למשל: 8"
              autoFocus={tapped}
              aria-invalid={invalid || undefined}
              className="[&_[aria-invalid]]:border-danger"
            />
          )}
          <p
            aria-live="polite"
            className={cn('text-sm', note.short ? 'text-warning-text' : 'text-fg-muted')}
          >
            {note.text}
          </p>
        </div>
      )}
    </Card>
  )
}
