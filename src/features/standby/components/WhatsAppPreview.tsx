interface Props {
  displayedText: string
  isEditing: boolean
  editDraft: string
  onEditDraftChange: (text: string) => void
  isCustomized: boolean
  onStartEdit: () => void
  onConfirmEdit: () => void
  onCancelEdit: () => void
  onRevert: () => void
}

export default function WhatsAppPreview({
  displayedText,
  isEditing,
  editDraft,
  onEditDraftChange,
  isCustomized,
  onStartEdit,
  onConfirmEdit,
  onCancelEdit,
  onRevert,
}: Props) {
  return (
    <div className="mb-4">
      <p className="mb-2 text-xs font-medium text-gray-500 dark:text-gray-400">
        תצוגה מקדימה - כך זה ייראה בווטסאפ
      </p>
      <div className="relative">
        {!isEditing && (
          <button
            onClick={onStartEdit}
            aria-label="ערוך טקסט"
            className="absolute top-2 left-2 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-gray-200/80 text-lg active:bg-gray-300 dark:bg-gray-700/80 dark:active:bg-gray-600"
          >
            ✏️
          </button>
        )}
        {isEditing ? (
          <textarea
            value={editDraft}
            onChange={(e) => onEditDraftChange(e.target.value)}
            dir="rtl"
            className="w-full whitespace-pre-wrap break-words rounded-2xl bg-gray-100 p-4 text-sm font-sans text-gray-800 dark:bg-gray-800/80 dark:text-gray-200 min-h-[200px] outline-none ring-2 ring-blue-500 resize-none"
          />
        ) : (
          <pre
            dir="rtl"
            className="whitespace-pre-wrap break-words rounded-2xl bg-gray-100 p-4 font-sans text-sm text-gray-800 dark:bg-gray-800/80 dark:text-gray-200"
          >
            {displayedText}
          </pre>
        )}
      </div>

      {/* Edit action buttons */}
      {isEditing && (
        <div className="mt-2 flex gap-2">
          <button
            onClick={onConfirmEdit}
            className="flex-1 min-h-[44px] rounded-2xl bg-green-600 py-2.5 text-sm font-semibold text-white active:bg-green-700"
          >
            אשר
          </button>
          <button
            onClick={onCancelEdit}
            className="flex-1 min-h-[44px] rounded-2xl border border-gray-300 py-2.5 text-sm text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
          >
            בטל
          </button>
        </div>
      )}

      {/* Revert to original button */}
      {!isEditing && isCustomized && (
        <button
          onClick={onRevert}
          className="mt-2 min-h-[44px] w-full rounded-2xl border border-gray-300 py-2.5 text-sm text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ↩ חזור לטקסט המקורי
        </button>
      )}
    </div>
  )
}
