import { useRef, useState, type ReactNode, type Ref } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  saveCitationAuthorLink,
  clearCitationAuthorLink,
} from '../../citations/storage/citationAuthorLinks'
import { ChevronLeft, Dices, Library } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import Select from '../../../shared/ui/Select'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import { flash } from '../../../shared/ui/motion'
import ManualCitationFields from './ManualCitationFields'
import type { Member, WizardSession } from '../../../shared/types'
import type { ReviewCitation } from '../hooks/useReviewCitation'

/** Step 4's shortcut above the stations scrolls here. */
export const citationSectionId = 'review-citation'

export default function ReviewCitationSection({
  citation,
  groupMembers,
  updateSession,
  saveDraft,
}: {
  citation: ReviewCitation
  groupMembers: Member[]
  updateSession: (patch: Partial<WizardSession>) => void
  saveDraft: () => void
}) {
  const navigate = useNavigate()
  const {
    citationMode,
    setCitationMode,
    selectedCitation,
    rerollCitation,
    citationLinkedMemberId,
    setCitationLinkedMemberId,
  } = citation

  const [modeTapped, setModeTapped] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  // A draw can land on the same quote, so the card shows that it ran.
  function reroll() {
    rerollCitation()
    if (cardRef.current) flash(cardRef.current)
  }

  const openCollection = () => {
    saveDraft()
    navigate('/citations', { state: { selectionMode: true } })
  }

  return (
    <section id={citationSectionId} className="mb-6">
      <p className="mb-1.5 text-sm font-medium text-fg">ציטוט</p>

      <SegmentedControl
        label="סוג ציטוט"
        value={citationMode}
        onChange={(mode) => {
          setCitationMode(mode)
          setModeTapped(true)
        }}
        options={[
          { value: 'random', label: 'ציטוט אקראי' },
          { value: 'collection', label: 'בחר מהאוסף' },
          { value: 'manual', label: 'ציטוט ידני' },
        ]}
      />

      <div className="mt-3">
        {/* Random mode */}
        {citationMode === 'random' &&
          (selectedCitation ? (
            <CitationCard
              cardRef={cardRef}
              text={selectedCitation.text}
              author={selectedCitation.author}
            >
              <Button variant="ghost" icon={Dices} onClick={reroll} className="text-accent-text">
                הגרל שוב
              </Button>
            </CitationCard>
          ) : (
            <Card>
              <p className="text-base text-fg-muted">אין ציטוטים זמינים.</p>
            </Card>
          ))}

        {/* Collection mode */}
        {citationMode === 'collection' &&
          (selectedCitation ? (
            <CitationCard text={selectedCitation.text} author={selectedCitation.author}>
              <Button
                variant="ghost"
                icon={Library}
                onClick={openCollection}
                className="text-accent-text"
              >
                שנה בחירה
              </Button>
            </CitationCard>
          ) : (
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              icon={Library}
              iconEnd={ChevronLeft}
              onClick={openCollection}
              className="border-dashed text-accent-text"
            >
              פתח את האוסף
            </Button>
          ))}

        {/* Warrior link: shown when a DB citation with an author is selected (random or collection) */}
        {(citationMode === 'random' || citationMode === 'collection') &&
          selectedCitation?.author &&
          groupMembers.length > 0 && (
            <Select
              label="לוחם מקושר (אופציונלי)"
              value={citationLinkedMemberId}
              onChange={(e) => {
                const val = e.target.value
                setCitationLinkedMemberId(val)
                if (val) saveCitationAuthorLink(selectedCitation.author, val)
                else clearCitationAuthorLink(selectedCitation.author)
              }}
              className="mt-3"
            >
              <option value="">ללא שיוך</option>
              {groupMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          )}

        {/* Manual mode */}
        {citationMode === 'manual' && (
          <ManualCitationFields
            citation={citation}
            groupMembers={groupMembers}
            updateSession={updateSession}
            autoFocus={modeTapped}
          />
        )}
      </div>
    </section>
  )
}

function CitationCard({
  cardRef,
  text,
  author,
  children,
}: {
  cardRef?: Ref<HTMLDivElement>
  text: string
  author: string | undefined
  children: ReactNode
}) {
  return (
    <Card ref={cardRef}>
      <p className="text-base text-fg">״{text}״</p>
      {author && <p className="mt-1 text-sm text-fg-muted">— {author}</p>}
      <div className="-mb-2 -mr-2 mt-1">{children}</div>
    </Card>
  )
}
