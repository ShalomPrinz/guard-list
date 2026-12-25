import { useState } from 'react'
import { inputClass } from '../../../shared/ui/Field'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Switch from '../../../shared/ui/Switch'
import TimePicker from '../../../shared/ui/TimePicker'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'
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
  // A field opened by a tap here gets the cursor; one that opens with the section doesn't.
  const [tapped, setTapped] = useState(false)

  return (
    <div>
      <Switch
        label="הוסף הערה"
        checked={noteEnabled}
        onChange={(enabled) => {
          setTapped(true)
          onNoteEnabledChange(enabled)
        }}
      />

      {noteEnabled && (
        <div className="animate-fadein mb-1 mt-2 flex flex-col gap-3">
          <SegmentedControl
            label="סוג ההערה"
            options={modes}
            value={noteMode}
            onChange={(mode) => {
              setTapped(true)
              onNoteModeChange(mode)
            }}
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
              autoFocus={tapped}
              ref={cursorAtEnd}
              className={inputClass}
            />
          )}
        </div>
      )}
    </div>
  )
}
