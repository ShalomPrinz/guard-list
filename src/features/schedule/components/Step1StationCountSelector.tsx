import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Field from '../../../shared/ui/Field'
import { FIXED_COUNTS } from '../logic/stationForms'

interface Props {
  stationCount: number
  useCustom: boolean
  customStr: string
  onFixedCount: (n: number) => void
  onCustomOpen: () => void
  onCustomChange: (val: string) => void
}

const CUSTOM = 'custom'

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
      <p className="mb-1.5 text-sm font-medium text-fg">מספר עמדות</p>
      <SegmentedControl<number | typeof CUSTOM>
        label="מספר עמדות"
        value={useCustom ? CUSTOM : stationCount}
        onChange={(v) => (v === CUSTOM ? onCustomOpen() : onFixedCount(v))}
        options={[
          ...FIXED_COUNTS.map((n) => ({ value: n, label: String(n) })),
          { value: CUSTOM, label: 'אחר' },
        ]}
      />
      {useCustom && (
        <Field
          label="מספר עמדות אחר"
          hideLabel
          type="number"
          inputMode="numeric"
          min={5}
          max={10}
          value={customStr}
          onChange={(e) => onCustomChange(e.target.value)}
          placeholder="מספר עמדות"
          autoFocus
          className="mt-3 w-40"
        />
      )}
    </div>
  )
}
