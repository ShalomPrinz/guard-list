import { toast } from 'react-toastify'
import type { Group } from '../../../shared/types'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import { deleteGroup } from '../../groups/storage/groups'
import { useSharedGroup } from '../hooks/useSharedGroup'

interface Props {
  group: Pick<Group, 'id' | 'name'>
  /** Called in the same event as the delete, or right after a shared group was left. */
  onDeleted: () => void
  onCancel: () => void
}

/** Asks before deleting a group; a shared one is left first, and stays with the others. */
export default function DeleteGroupDialog({ group, onDeleted, onCancel }: Props) {
  const { isShared, isOut, others, invite, loadingAction, leave } = useSharedGroup(group.id)

  function consequence(): string {
    if (!isShared || isOut) return ''
    if (others.length > 0) return ` היא תימחק רק מהטלפון הזה, ותישאר אצל ${others.join(', ')}.`
    return invite ? ' הקישור ששלחת יפסיק לעבוד.' : ''
  }

  async function handleConfirm() {
    if (!isShared) deleteGroup(group.id)
    else if ((await leave()) === 'unreachable') {
      toast.error('אין כרגע חיבור לשרת, ולכן הקבוצה לא נמחקה. נסה שוב.')
      return
    }
    onDeleted()
  }

  return (
    <ConfirmDialog
      message={`למחוק את "${group.name}"?${consequence()}`}
      loading={loadingAction === 'leave'}
      onConfirm={() => void handleConfirm()}
      onCancel={onCancel}
    />
  )
}
