import type { Group } from '../../../shared/types'
import Select from '../../../shared/ui/Select'
import { countBaseMembers } from '../logic/stationForms'

interface Props {
  groups: Group[]
  selectedGroupId: string
  onChange: (groupId: string) => void
}

export default function Step1GroupSelector({ groups, selectedGroupId, onChange }: Props) {
  const known = groups.some((g) => g.id === selectedGroupId)
  if (groups.length === 1 && known) {
    return (
      <div className="mb-6">
        <p className="mb-1.5 text-sm font-medium text-fg">קבוצה</p>
        <div className="flex min-h-11 items-center rounded-xl border border-line bg-surface-muted px-3 text-base text-fg">
          {groups[0].name}
          <span className="mr-2 text-sm text-fg-muted">({countBaseMembers(groups[0])} זמינים)</span>
        </div>
      </div>
    )
  }
  return (
    <Select
      label="קבוצה"
      value={known ? selectedGroupId : ''}
      onChange={(e) => onChange(e.target.value)}
      className="mb-6"
    >
      {/* A saved list outlives its group */}
      {!known && (
        <option value="" disabled>
          בחר קבוצה
        </option>
      )}
      {groups.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name} ({countBaseMembers(g)} זמינים)
        </option>
      ))}
    </Select>
  )
}
