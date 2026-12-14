import Card from '../../../shared/ui/Card'
import { inputClass } from '../../../shared/ui/Field'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Switch from '../../../shared/ui/Switch'
import TimePicker from '../../../shared/ui/TimePicker'
import type { NoteMode } from '../logic/standbyText'

interface Props {
  noteEnabled: boolean
  onNoteEnabledChange: (enabled: boolean) => void
  noteMode: NoteMode
  onNoteModeChange: (mode: NoteMode) => void
  noteTime: string
  onNoteTimeChange: (time: string) => void
  noteText: string
  onNoteTextChange: (text: string) => void
}

const modes = [
  { value: 'time' as const, label: 'שעת התחלה' },
  { value: 'freetext' as const, label: 'טקסט חופשי' },
]

export default function NoteSection({
  noteEnabled,
  onNoteEnabledChange,
  noteMode,
  onNoteModeChange,
  noteTime,
  onNoteTimeChange,
  noteText,
  onNoteTextChange,
}: Props) {
  return (
    <Card className="mb-6 py-2">
      <Switch label="הוסף הערה" checked={noteEnabled} onChange={onNoteEnabledChange} />

      {noteEnabled && (
        <div className="animate-fadein mb-2 mt-2 flex flex-col gap-3">
          <SegmentedControl
            label="סוג ההערה"
            options={modes}
            value={noteMode}
            onChange={onNoteModeChange}
          />

          {noteMode === 'time' && (
            <TimePicker value={noteTime} onChange={onNoteTimeChange} label="שעת ההתחלה" />
          )}

          {noteMode === 'freetext' && (
            <input
              type="text"
              aria-label="טקסט ההערה"
              value={noteText}
              onChange={(e) => onNoteTextChange(e.target.value)}
              placeholder="הזן טקסט חופשי..."
              className={inputClass}
            />
          )}
        </div>
      )}
    </Card>
  )
}
