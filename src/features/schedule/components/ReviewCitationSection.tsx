import { useNavigate } from 'react-router-dom'
import {
  saveCitationAuthorLink,
  clearCitationAuthorLink,
} from '../../citations/storage/citationAuthorLinks'
import ManualCitationFields from './ManualCitationFields'
import type { Member, WizardSession } from '../../../shared/types'
import type { ReviewCitation } from '../hooks/useReviewCitation'

export default function ReviewCitationSection({
  citation,
  groupMembers,
  updateSession,
}: {
  citation: ReviewCitation
  groupMembers: Member[]
  updateSession: (patch: Partial<WizardSession>) => void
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

  return (
    <div className="mb-6">
      <label className="mb-2 block text-sm text-gray-500 dark:text-gray-400">ציטוט</label>

      {/* Mode toggle */}
      <div className="mb-3 flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
        {(['random', 'collection', 'manual'] as const).map((mode) => (
          <button
            key={mode}
            onClick={() => setCitationMode(mode)}
            className={`flex-1 rounded-lg py-2 text-xs font-medium transition-colors ${
              citationMode === mode
                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-gray-100'
                : 'text-gray-500 active:text-gray-700 dark:text-gray-400'
            }`}
          >
            {mode === 'random'
              ? 'ציטוט אקראי'
              : mode === 'collection'
                ? 'בחר מהאוסף'
                : 'ציטוט ידני'}
          </button>
        ))}
      </div>

      {/* Random mode */}
      {citationMode === 'random' && (
        <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/50">
          {selectedCitation ? (
            <>
              <p className="mb-1 text-sm text-gray-900 dark:text-gray-100">
                ״{selectedCitation.text}״
              </p>
              {selectedCitation.author && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  — {selectedCitation.author}
                </p>
              )}
              <button
                onClick={handleRerollCitation}
                className="mt-3 text-xs text-blue-600 dark:text-blue-400"
              >
                הגרל שוב
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-500 dark:text-gray-400">אין ציטוטים זמינים.</p>
          )}
        </div>
      )}

      {/* Collection mode */}
      {citationMode === 'collection' && (
        <>
          {selectedCitation ? (
            <div className="rounded-xl bg-gray-50 p-4 dark:bg-gray-800/50">
              <p className="mb-1 text-sm text-gray-900 dark:text-gray-100">
                ״{selectedCitation.text}״
              </p>
              {selectedCitation.author && (
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  — {selectedCitation.author}
                </p>
              )}
              <button
                onClick={() => navigate('/citations', { state: { selectionMode: true } })}
                className="mt-3 text-xs text-blue-600 dark:text-blue-400"
              >
                שנה בחירה
              </button>
            </div>
          ) : (
            <button
              onClick={() => navigate('/citations', { state: { selectionMode: true } })}
              className="w-full rounded-xl border border-dashed border-gray-300 py-4 text-sm text-blue-600 dark:border-gray-600 dark:text-blue-400"
            >
              בחר מהאוסף →
            </button>
          )}
        </>
      )}

      {/* Warrior link — shown when a DB citation with an author is selected (random or collection) */}
      {(citationMode === 'random' || citationMode === 'collection') &&
        selectedCitation?.author &&
        groupMembers.length > 0 && (
          <div className="mt-3">
            <label className="mb-1 block text-xs text-gray-400 dark:text-gray-500">
              לוחם מקושר (אופציונלי)
            </label>
            <select
              value={citationLinkedMemberId}
              onChange={(e) => {
                const val = e.target.value
                setCitationLinkedMemberId(val)
                if (val) saveCitationAuthorLink(selectedCitation.author, val)
                else clearCitationAuthorLink(selectedCitation.author)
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

      {/* Manual mode */}
      {citationMode === 'manual' && (
        <ManualCitationFields
          citation={citation}
          groupMembers={groupMembers}
          updateSession={updateSession}
        />
      )}
    </div>
  )
}
