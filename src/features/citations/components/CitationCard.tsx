import { toast } from 'react-toastify'
import { isMine } from '../logic/collection'
import type { Citation, Member } from '../../../shared/types'
import WarriorLinkSelect from './WarriorLinkSelect'
import { cn } from '../../../shared/ui/cn'

interface Props {
  citation: Citation
  currentUsername: string | null
  selectionMode: boolean
  allMembers: Member[]
  linkedMemberId: string
  /** Small print about this citation. */
  note?: string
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
  note,
  onSelect,
  onEdit,
  onLinkChange,
}: Props) {
  const canEditDelete = isMine(citation, currentUsername)
  const tappable = selectionMode || canEditDelete
  const canLink = !!citation.author && allMembers.length > 0
  return (
    <li className="relative rounded-2xl border border-line bg-surface shadow-sm">
      <div className="flex items-start gap-3 px-4 pt-3">
        {/* The button's ::after covers the card, so all of it but the warrior select is one tap. */}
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
            'min-w-0 flex-1 whitespace-pre-line break-words text-start text-base font-medium text-fg after:absolute after:inset-0 after:rounded-2xl after:transition-colors after:duration-150 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent',
            tappable ? 'hover:after:bg-fg/[0.03] active:after:bg-fg/[0.06]' : 'cursor-default',
          )}
        >
          {citation.text}
        </button>
        {citation.usedInListIds.length > 0 && (
          <span className="shrink-0 rounded-full bg-accent-soft px-2.5 py-0.5 text-sm font-medium text-accent-text">
            נוצל
          </span>
        )}
      </div>
      {note && <p className="px-4 pt-1 text-sm text-warning-text">{note}</p>}
      <div
        className={cn(
          'flex items-center justify-between gap-3 px-4',
          canLink ? 'min-h-11' : 'pb-3 pt-1',
        )}
      >
        <span className="min-w-0 truncate text-sm text-fg-muted">
          {citation.author ? `— ${citation.author}` : ''}
        </span>
        {canLink && (
          <WarriorLinkSelect
            members={allMembers}
            value={linkedMemberId}
            onChange={(memberId) => onLinkChange(citation, memberId)}
          />
        )}
      </div>
    </li>
  )
}
