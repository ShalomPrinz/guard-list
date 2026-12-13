import type { Group } from '../../../shared/types'

interface Props {
  groups: Group[]
  group: Group | undefined
  selectedGroupId: string
  onSelect: (groupId: string) => void
}

export default function GroupPicker({ groups, group, selectedGroupId, onSelect }: Props) {
  return (
    <>
      {/* Group selector — only shown when multiple groups exist */}
      {groups.length > 1 && (
        <div className="mb-4">
          <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
            קבוצה
          </label>
          <select
            value={selectedGroupId}
            onChange={(e) => onSelect(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Group subtitle */}
      {group && groups.length === 1 && (
        <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">{group.name}</p>
      )}
    </>
  )
}
