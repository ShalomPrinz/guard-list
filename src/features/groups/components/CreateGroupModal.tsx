import { useState } from 'react'
import type { Group } from '../../../shared/types'
import { upsertGroup } from '../storage/groups'
import Modal from '../../../shared/ui/Modal'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'

interface Props {
  onCreated: (group: Group) => void
  onCancel: () => void
}

export default function CreateGroupModal({ onCreated, onCancel }: Props) {
  const [groupName, setGroupName] = useState('')
  const [error, setError] = useState('')

  function handleCreate() {
    const name = groupName.trim()
    if (!name) {
      setError('שם הקבוצה נדרש')
      return
    }

    const group: Group = {
      id: crypto.randomUUID(),
      name,
      members: [],
      createdAt: new Date().toISOString(),
    }

    upsertGroup(group)
    onCreated(group)
  }

  return (
    <Modal
      onClose={onCancel}
      title="קבוצה חדשה"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} className="flex-1">
            ביטול
          </Button>
          <Button onClick={handleCreate} className="flex-1">
            צור
          </Button>
        </>
      }
    >
      <Field
        label="שם הקבוצה"
        type="text"
        value={groupName}
        onChange={(e) => {
          setGroupName(e.target.value)
          setError('')
        }}
        placeholder="למשל: מחלקה א'"
        error={error}
        autoFocus
      />
    </Modal>
  )
}
