import { toast } from 'react-toastify'
import { isOwnCitation } from '../logic/citationSections'
import type { Citation, Member } from '../../../shared/types'
import Select from '../../../shared/ui/Select'
import { cn } from '../../../shared/ui/cn'

interface Props {
  citation: Citation
  currentUsername: string | null
  selectionMode: boolean
  allMembers: Member[]
  linkedMemberId: string
  onSelect: (citation: Citation) => void
  onEdit: (citation: Citation) => void
  onLinkChange: (citation: Citation, memberId: string) => void
}

export default function CitationCard({
  citation,
  currentUsername,
  selectionMode,
  allMembers,
  linkedMemberId,
  onSelect,
  onEdit,
  onLinkChange,
}: Props) {
  const canEditDelete = isOwnCitation(citation, currentUsername)
  const tappable = selectionMode || canEditDelete
  return (
    <li className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
      <button
        type="button"
        onClick={() => {
          if (selectionMode) {
            onSelect(citation)
            return
          }
          if (canEditDelete) {
            onEdit(citation)
            return
          }
          toast.error('לא ניתן לערוך ציטוט שנוצר על ידי משתמש אחר')
        }}
        className={cn(
          'flex min-h-[60px] w-full items-center gap-3 px-4 py-3 text-start transition-colors duration-150 focus-visible:bg-surface-muted focus-visible:outline-none',
          tappable ? 'hover:bg-surface-muted/60 active:bg-surface-muted' : 'cursor-default',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium text-fg">{citation.text}</span>
          <span className="block text-sm text-fg-muted">
            {citation.author ? `— ${citation.author}` : ''}
          </span>
        </span>
        {citation.usedInListIds.length > 0 && (
          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-sm font-medium text-accent-text">
            נוצל
          </span>
        )}
      </button>
      {citation.author && allMembers.length > 0 && (
        <div className="px-4 pb-3">
          <Select
            label="לוחם מקושר"
            hideLabel
            value={linkedMemberId}
            onChange={(e) => onLinkChange(citation, e.target.value)}
          >
            <option value="">ללא לוחם מקושר</option>
            {allMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </div>
      )}
    </li>
  )
}
