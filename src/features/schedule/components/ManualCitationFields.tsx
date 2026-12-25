import { formatAuthorName } from '../../citations/logic/citations'
import Field, { inputClass } from '../../../shared/ui/Field'
import Select from '../../../shared/ui/Select'
import Switch from '../../../shared/ui/Switch'
import { cn } from '../../../shared/ui/cn'
import type { Member, WizardSession } from '../../../shared/types'
import { cursorAtEnd } from '../../../shared/ui/cursorAtEnd'
import type { ReviewCitation } from '../hooks/useReviewCitation'

export default function ManualCitationFields({
  citation,
  groupMembers,
  updateSession,
  autoFocus,
}: {
  citation: ReviewCitation
  groupMembers: Member[]
  updateSession: (patch: Partial<WizardSession>) => void
  /** Opened by a tap, so the quote gets the cursor. */
  autoFocus: boolean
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
    chooseManualWarrior,
  } = citation

  return (
    <>
      <textarea
        value={quote}
        onChange={(e) => setQuote(e.target.value)}
        placeholder="הוסף ציטוט..."
        aria-label="ציטוט"
        rows={2}
        autoFocus={autoFocus}
        ref={cursorAtEnd}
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
          {groupMembers.length > 0 && (
            <Select
              label="שייך ללוחם (אופציונלי)"
              value={manualLinkedMemberId}
              onChange={(e) => chooseManualWarrior(e.target.value)}
            >
              <option value="">ללא שיוך</option>
              {groupMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}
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
