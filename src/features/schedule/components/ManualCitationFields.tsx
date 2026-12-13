import { formatAuthorName } from '../../citations/logic/citations'
import Field, { inputClass } from '../../../shared/ui/Field'
import Select from '../../../shared/ui/Select'
import Switch from '../../../shared/ui/Switch'
import { cn } from '../../../shared/ui/cn'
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
        aria-label="ציטוט"
        rows={2}
        className={cn(inputClass, 'resize-none py-2.5')}
      />
      {quote.trim() && (
        <div className="animate-fadein mt-3 flex flex-col gap-3">
          {/* The auto-format switch stays first in the DOM, ahead of "save to collection" */}
          <Switch
            label="עיצוב אוטומטי של שם"
            checked={autoFormatAuthor}
            onChange={(next) => {
              setAutoFormatAuthor(next)
              updateSession({ autoFormatAuthor: next })
            }}
          />
          <Field
            label="מחבר הציטוט"
            value={quoteAuthor}
            onChange={(e) => setQuoteAuthor(e.target.value)}
            onBlur={() => {
              if (!autoFormatAuthor) return
              const formatted = formatAuthorName(quoteAuthor)
              setQuoteAuthor(formatted)
              updateSession({ quoteAuthor: formatted })
            }}
            placeholder="שם המחבר..."
          />
          {groupMembers.length > 0 && (
            <Select
              label="שייך ללוחם (אופציונלי)"
              value={manualLinkedMemberId}
              onChange={(e) => {
                const val = e.target.value
                setManualLinkedMemberId(val)
                if (val && !quoteAuthor.trim()) {
                  const warrior = groupMembers.find((m) => m.id === val)
                  if (warrior) setQuoteAuthor(formatAuthorName(warrior.name))
                }
              }}
            >
              <option value="">ללא שיוך</option>
              {groupMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
          <Switch
            label="שמור לאוסף"
            checked={saveToCollection}
            onChange={(next) => {
              setSaveToCollection(next)
              updateSession({ saveToCollection: next })
            }}
          />
        </div>
      )}
    </>
  )
}
