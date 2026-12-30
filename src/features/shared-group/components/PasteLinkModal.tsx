import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import Modal from '../../../shared/ui/Modal'
import { inviteFromText, joinGroupPath } from '../logic/link'

/** Opens a group's link inside the installed app, as a tap on one opens the browser instead. */
export default function PasteLinkModal({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function open() {
    const invite = inviteFromText(text)
    if (!invite) {
      setError(
        text.trim() ? 'זה לא קישור לקבוצה. העתק שוב את כל ההודעה.' : 'הדבק כאן את הקישור שקיבלת',
      )
      return
    }
    onClose()
    navigate(joinGroupPath(invite))
  }

  return (
    <Modal
      onClose={onClose}
      title="הצטרפות עם קישור"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="flex-1">
            ביטול
          </Button>
          <Button onClick={open} className="flex-1">
            המשך
          </Button>
        </>
      }
    >
      <Field
        label="הקישור לקבוצה"
        type="text"
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError('')
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') open()
        }}
        placeholder="הדבק כאן"
        error={error}
        autoFocus
      />
    </Modal>
  )
}
