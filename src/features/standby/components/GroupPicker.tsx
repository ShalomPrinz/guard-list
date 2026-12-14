import type { Group } from '../../../shared/types'
import Select from '../../../shared/ui/Select'

interface Props {
  groups: Group[]
  selectedGroupId: string
  onSelect: (groupId: string) => void
}

/** The group selector, shown only when there is more than one group. */
export default function GroupPicker({ groups, selectedGroupId, onSelect }: Props) {
  if (groups.length <= 1) return null
  return (
    <Select
      label="קבוצה"
      value={selectedGroupId}
      onChange={(e) => onSelect(e.target.value)}
      className="mb-4"
    >
      {groups.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </Select>
  )
}
