import { toast } from 'react-toastify'
import { isOwnCitation } from '../logic/citationSections'
import type { Citation, Member } from '../../../shared/types'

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
  return (
    <li className="rounded-2xl bg-white dark:bg-gray-800">
      <div
        role="button"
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
        className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${selectionMode || canEditDelete ? 'cursor-pointer active:bg-gray-50 dark:active:bg-gray-700' : 'cursor-default'}`}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {citation.text}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {citation.author ? `— ${citation.author}` : ''}
          </p>
        </div>
        {citation.usedInListIds.length > 0 && (
          <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
            נוצל
          </span>
        )}
      </div>
      {citation.author && allMembers.length > 0 && (
        <div className="px-4 pb-3" onClick={(e) => e.stopPropagation()}>
          <select
            value={linkedMemberId}
            onChange={(e) => onLinkChange(citation, e.target.value)}
            className="w-full rounded-lg bg-gray-100 px-3 py-1.5 text-xs text-gray-700 outline-none dark:bg-gray-700 dark:text-gray-300"
          >
            <option value="">ללא לוחם מקושר</option>
            {allMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}
    </li>
  )
}
