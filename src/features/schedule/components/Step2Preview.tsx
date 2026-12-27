import type { RoundingAlgorithm } from '../../../shared/types'
import Card from '../../../shared/ui/Card'
import Select from '../../../shared/ui/Select'

interface PreviewRow {
  id: string
  name: string
  count: number
  minutes: number
  /** The last shift, which an exact end hour may make shorter or longer than the others. */
  lastMinutes: number
  endTime: string
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} דק'`
  if (m === 0) return `${h} ש'`
  return `${h} ש' ${m} דק'`
}

/** What the chosen times come to at each station, with the rounding that shapes them. */
export default function Step2Preview({
  rows,
  emptyHint,
  rounding,
  onRoundingChange,
}: {
  rows: PreviewRow[]
  /** Shown while no duration can be worked out yet. */
  emptyHint: string
  rounding: RoundingAlgorithm
  onRoundingChange: (rounding: RoundingAlgorithm) => void
}) {
  const hasDurations = rows.some((r) => r.minutes > 0)

  return (
    <Card>
      <p className="mb-2 text-sm font-semibold text-fg-muted">זמן שמירה בכל עמדה</p>
      <div className="flex flex-col gap-2">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0 truncate text-base text-fg">{r.name}</span>
            <div className="flex shrink-0 items-baseline gap-2 text-sm text-fg-muted">
              {r.minutes > 0 && (
                <span className="text-base font-semibold tabular-nums text-fg">
                  {formatDuration(r.minutes)}
                </span>
              )}
              <span>
                {r.minutes > 0 && '× '}
                {r.count} שומרים
              </span>
              {r.minutes > 0 && r.count > 0 && <span className="tabular-nums">עד {r.endTime}</span>}
            </div>
            {r.lastMinutes !== r.minutes && (
              <p className="w-full text-end text-sm text-fg-muted">
                האחרון שומר {formatDuration(r.lastMinutes)}
              </p>
            )}
          </div>
        ))}
      </div>
      {!hasDurations && <p className="mt-3 text-sm text-fg-muted">{emptyHint}</p>}
      <Select
        label="עיגול משך המשמרת"
        value={rounding}
        onChange={(e) => onRoundingChange(e.target.value as RoundingAlgorithm)}
        className="mt-3 border-t border-line pt-3 dark:[color-scheme:dark]"
      >
        <option value="round-up-10">עיגול למעלה ל-10 דקות (מומלץ)</option>
        <option value="round-up-5">עיגול למעלה ל-5 דקות</option>
        <option value="round-nearest">עיגול לדקה הקרובה</option>
      </Select>
    </Card>
  )
}
