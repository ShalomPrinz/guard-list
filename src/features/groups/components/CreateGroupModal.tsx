import { useState } from 'react'
import type { Group } from '../../../shared/types'
import { isInstalledApp } from '../../../services/installHandoff'
import PasteLinkModal from '../../shared-group/components/PasteLinkModal'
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
  const [isJoining, setIsJoining] = useState(false)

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

  if (isJoining) return <PasteLinkModal onClose={onCancel} />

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
      {/* In a browser a tap on the link does the same */}
      {isInstalledApp() && (
        <Button
          variant="ghost"
          onClick={() => setIsJoining(true)}
          className="-mb-2 mt-2 self-center text-sm !text-fg-muted"
        >
          הצטרפות עם קישור
        </Button>
      )}
    </Modal>
  )
}
