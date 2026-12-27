import { useState } from 'react'
import type { RoundLimit, TimeInputMode, WizardStation } from '../../../shared/types'
import Card from '../../../shared/ui/Card'
import Field from '../../../shared/ui/Field'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Switch from '../../../shared/ui/Switch'
import TimePicker from '../../../shared/ui/TimePicker'
import { cn } from '../../../shared/ui/cn'
import type useRoundLimit from '../hooks/useRoundLimit'
import { describeLimit, type GuardPlan } from '../logic/roundLimit'

/** Step 2's advanced option: a closed switch that opens to an hour or a number of warriors to stop at. */
export default function RoundLimitFields({
  roundLimit,
  timeMode,
  plan,
  baseCount,
  stations,
  minutes,
  invalid,
  onEdit,
}: {
  roundLimit: ReturnType<typeof useRoundLimit>
  timeMode: TimeInputMode
  plan: GuardPlan
  baseCount: number
  stations: WizardStation[]
  /** Each station's shift. */
  minutes: number[]
  invalid: boolean
  onEdit: () => void
}) {
  const { limit, open, by } = roundLimit
  const [tapped, setTapped] = useState(false)
  const note = limit && describeLimit(limit, plan, baseCount, timeMode, stations, minutes)

  return (
    <Card className="!py-2">
      <Switch
        label="לא כולם שומרים בסבב הזה"
        checked={open}
        onChange={(on) => {
          roundLimit.setOpen(on)
          setTapped(true)
          onEdit()
        }}
      />
      {note && (
        <div data-field="limit" className="flex animate-fadein flex-col gap-3 pb-2 pt-3">
          {timeMode === 'fixed-duration' && (
            <SegmentedControl<RoundLimit['by']>
              label="מתי עוצרים"
              value={by}
              onChange={(next) => {
                roundLimit.setBy(next)
                setTapped(true)
                onEdit()
              }}
              options={[
                { value: 'hour', label: 'עד שעה' },
                { value: 'count', label: 'מספר לוחמים' },
              ]}
            />
          )}
          {by === 'hour' ? (
            <div>
              <p className="mb-1.5 text-sm font-medium text-fg">שומרים עד</p>
              <TimePicker
                label="שומרים עד"
                value={roundLimit.stopTime}
                onChange={(v) => {
                  roundLimit.setStopTime(v)
                  onEdit()
                }}
                invalid={invalid}
              />
            </div>
          ) : (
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
