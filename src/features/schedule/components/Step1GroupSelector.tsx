import type { Group } from '../../../shared/types'
import { countBaseMembers } from '../logic/stationForms'

interface Props {
  groups: Group[]
  selectedGroupId: string
  onChange: (groupId: string) => void
}

export default function Step1GroupSelector({ groups, selectedGroupId, onChange }: Props) {
  return (
    <div className="mb-6">
      <label className="mb-1 block text-sm text-gray-500 dark:text-gray-400">קבוצה</label>
      {groups.length === 1 ? (
        <div className="rounded-xl bg-gray-100 px-4 py-2.5 text-gray-900 dark:bg-gray-800 dark:text-gray-100">
          {groups[0].name}
          <span className="mr-2 text-xs text-gray-500 dark:text-gray-400">
            ({countBaseMembers(groups[0])} זמינים)
          </span>
        </div>
      ) : (
        <select
          value={selectedGroupId}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
        >
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name} ({countBaseMembers(g)} זמינים)
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
