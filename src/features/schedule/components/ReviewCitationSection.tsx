import type { ReactNode } from 'react'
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
    rerollCitation: handleRerollCitation,
    citationLinkedMemberId,
    setCitationLinkedMemberId,
  } = citation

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
        onChange={setCitationMode}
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
            <CitationCard text={selectedCitation.text} author={selectedCitation.author}>
              <Button
                variant="ghost"
                icon={Dices}
                onClick={handleRerollCitation}
                className="text-accent-text"
              >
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
          />
        )}
      </div>
    </section>
  )
}

function CitationCard({
  text,
  author,
  children,
}: {
  text: string
  author: string | undefined
  children: ReactNode
}) {
  return (
    <Card>
      <p className="text-base text-fg">״{text}״</p>
      {author && <p className="mt-1 text-sm text-fg-muted">— {author}</p>}
      <div className="-mb-2 -mr-2 mt-1">{children}</div>
    </Card>
  )
}
