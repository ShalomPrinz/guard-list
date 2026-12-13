import { formatAuthorName } from '../../citations/logic/citations'
import type { Member, WizardSession } from '../../../shared/types'
import type { ReviewCitation } from '../hooks/useReviewCitation'

export default function ManualCitationFields({
  citation,
  groupMembers,
  updateSession,
}: {
  citation: ReviewCitation
  groupMembers: Member[]
  updateSession: (patch: Partial<WizardSession>) => void
}) {
  const {
    quote,
    setQuote,
    quoteAuthor,
    setQuoteAuthor,
    saveToCollection,
    setSaveToCollection,
    autoFormatAuthor,
    setAutoFormatAuthor,
    manualLinkedMemberId,
    setManualLinkedMemberId,
  } = citation

  return (
    <>
      <textarea
        value={quote}
        onChange={(e) => setQuote(e.target.value)}
        placeholder="הוסף ציטוט..."
        rows={2}
        className="w-full resize-none rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
      />
      {quote.trim() && (
        <>
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="text-sm text-gray-500 dark:text-gray-400">מחבר הציטוט</label>
              <div className="flex min-h-[44px] items-center gap-2">
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  עיצוב אוטומטי של שם
                </span>
                <button
                  role="switch"
                  aria-checked={autoFormatAuthor}
                  onClick={() => {
                    const next = !autoFormatAuthor
                    setAutoFormatAuthor(next)
                    updateSession({ autoFormatAuthor: next })
                  }}
                  className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                    autoFormatAuthor ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
                      autoFormatAuthor ? 'left-0.5 translate-x-5' : 'left-0.5 translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
            <input
              value={quoteAuthor}
              onChange={(e) => setQuoteAuthor(e.target.value)}
              onBlur={() => {
                if (!autoFormatAuthor) return
                const formatted = formatAuthorName(quoteAuthor)
                setQuoteAuthor(formatted)
                updateSession({ quoteAuthor: formatted })
              }}
              placeholder="שם המחבר..."
              className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
            />
          </div>
          {groupMembers.length > 0 && (
            <div className="mt-3">
              <label className="mb-1 block text-xs text-gray-400 dark:text-gray-500">
                שייך ללוחם (אופציונלי)
              </label>
              <select
                value={manualLinkedMemberId}
                onChange={(e) => {
                  const val = e.target.value
                  setManualLinkedMemberId(val)
                  if (val && !quoteAuthor.trim()) {
                    const warrior = groupMembers.find((m) => m.id === val)
                    if (warrior) setQuoteAuthor(formatAuthorName(warrior.name))
                  }
                }}
                className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-sm text-gray-900 outline-none dark:bg-gray-800 dark:text-gray-100"
              >
                <option value="">ללא שיוך</option>
                {groupMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="mt-3 flex min-h-[44px] items-center justify-between">
            <span className="text-sm text-gray-600 dark:text-gray-400">שמור לאוסף</span>
            <button
              role="switch"
              aria-checked={saveToCollection}
              onClick={() => {
                const next = !saveToCollection
                setSaveToCollection(next)
                updateSession({ saveToCollection: next })
              }}
              className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors duration-200 ${
                saveToCollection ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
              }`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${
                  saveToCollection ? 'left-0.5 translate-x-5' : 'left-0.5 translate-x-0'
                }`}
              />
            </button>
          </div>
        </>
      )}
    </>
  )
}
