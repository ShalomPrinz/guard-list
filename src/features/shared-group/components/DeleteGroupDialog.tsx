import type { Group } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import { useSharedGroup } from '../hooks/useSharedGroup'
import { leaveSharedGroup } from '../storage/shareSync'

interface Props {
  group: Pick<Group, 'id' | 'name'>
  /** Called in the same event as the delete. */
  onDeleted: () => void
  onCancel: () => void
}

/** Asks before deleting a group; a shared one goes from this phone alone, and stays with the others. */
export default function DeleteGroupDialog({ group, onDeleted, onCancel }: Props) {
  const { isShared, isOut, others, invite, status } = useSharedGroup(group.id)

  function consequence(): string {
    if (!isShared || isOut) return ''
    if (others.length > 0) return ` היא תימחק רק מהטלפון הזה, ותישאר אצל ${others.join(', ')}.`
    if (!invite) return ''
    // The last answer may be from before the connection was lost
    const isOffline = status === 'unreachable' || !navigator.onLine
    return ` הקישור ששלחת יפסיק לעבוד${isOffline ? ' כשהחיבור יחזור' : ''}.`
  }

  function handleConfirm() {
    leaveSharedGroup(group.id)
    onDeleted()
  }

  return (
    <ConfirmDialog
      message={`למחוק את "${group.name}"?${consequence()}`}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    />
  )
}
