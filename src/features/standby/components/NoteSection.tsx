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
    <div className="mb-4 rounded-2xl bg-gray-50 px-4 py-3 dark:bg-gray-800/60">
      {/* Enable toggle */}
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          checked={noteEnabled}
          onChange={(e) => onNoteEnabledChange(e.target.checked)}
          className="h-5 w-5 rounded accent-blue-600"
        />
        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">הוסף הערה</span>
      </label>

      {noteEnabled && (
        <div className="mt-3 flex flex-col gap-3">
          {/* Mode selector */}
          <div className="flex gap-2">
            <button
              onClick={() => onNoteModeChange('time')}
              className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                noteMode === 'time'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600'
              }`}
            >
              שעת התחלה
            </button>
            <button
              onClick={() => onNoteModeChange('freetext')}
              className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                noteMode === 'freetext'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-200 text-gray-700 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-300 dark:active:bg-gray-600'
              }`}
            >
              טקסט חופשי
            </button>
          </div>

          {/* Time picker */}
          {noteMode === 'time' && <TimePicker value={noteTime} onChange={onNoteTimeChange} />}

          {/* Free text input */}
          {noteMode === 'freetext' && (
            <input
              type="text"
              value={noteText}
              onChange={(e) => onNoteTextChange(e.target.value)}
              placeholder="הזן טקסט חופשי..."
              className="min-h-[44px] w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          )}
        </div>
      )}
    </div>
  )
}
