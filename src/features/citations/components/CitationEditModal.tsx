import Modal from '../../../shared/ui/Modal'
import { formatAuthorName } from '../logic/citations'
import { showsAuthorPreview } from '../logic/citationSections'
import type { Member } from '../../../shared/types'

export interface EditState {
  id: string | null // null = new citation
  text: string
  author: string
  linkedMemberId: string // '' = no link
}

interface Props {
  editing: EditState
  allMembers: Member[]
  onChange: (patch: Partial<EditState>) => void
  onAuthorBlur: () => void
  onDelete: () => void
  onClose: () => void
  onSave: () => void
}

export default function CitationEditModal({
  editing,
  allMembers,
  onChange,
  onAuthorBlur,
  onDelete,
  onClose,
  onSave,
}: Props) {
  const formattedPreview = formatAuthorName(editing.author)
  const showPreview = showsAuthorPreview(editing.author)
  return (
    <Modal onClose={onClose} title={editing.id === null ? 'ציטוט חדש' : 'עריכת ציטוט'}>
      {/* Text */}
      <label className="mb-1 block text-sm text-gray-500 dark:text-gray-400">טקסט הציטוט</label>
      <textarea
        value={editing.text}
        onChange={(e) => onChange({ text: e.target.value })}
        placeholder="הכנס טקסט ציטוט..."
        rows={3}
        className="mb-4 w-full resize-none rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
      />

      {/* Author */}
      <label className="mb-1 block text-sm text-gray-500 dark:text-gray-400">מחבר</label>
      <input
        value={editing.author}
        onChange={(e) => onChange({ author: e.target.value })}
        onBlur={onAuthorBlur}
        placeholder="שם המחבר..."
        className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:placeholder-gray-500 dark:ring-gray-600"
      />
      {showPreview && (
        <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">יוצג כ: {formattedPreview}</p>
      )}

      {/* Warrior link */}
      {allMembers.length > 0 && (
        <div className="mt-4">
          <label className="mb-1 block text-sm text-gray-500 dark:text-gray-400">
            לוחם מקושר (אופציונלי)
          </label>
          <select
            value={editing.linkedMemberId}
            onChange={(e) => onChange({ linkedMemberId: e.target.value })}
            className="w-full rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-900 outline-none dark:bg-gray-800 dark:text-gray-100"
          >
            <option value="">ללא שיוך</option>
            {allMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Actions */}
      <div className="mt-6 flex gap-3">
        {editing.id !== null && (
          <button
            onClick={onDelete}
            className="min-h-[44px] rounded-2xl border border-red-300 px-4 text-sm font-medium text-red-600 active:bg-red-50 dark:border-red-800 dark:text-red-400 dark:active:bg-red-900/20"
          >
            מחיקה
          </button>
        )}
        <button
          onClick={onClose}
          className="min-h-[44px] flex-1 rounded-2xl border border-gray-300 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ביטול
        </button>
        <button
          onClick={onSave}
          disabled={!editing.text.trim()}
          className="min-h-[44px] flex-1 rounded-2xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700 disabled:opacity-50"
        >
          שמור
        </button>
      </div>
    </Modal>
  )
}
