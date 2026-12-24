import Modal from './Modal'
import Button from './Button'

interface Props {
  message: string
  confirmLabel?: string
  confirmVariant?: 'danger' | 'primary'
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  message,
  confirmLabel = 'מחיקה',
  confirmVariant = 'danger',
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} className="flex-1">
            ביטול
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} className="flex-1">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="me-10 text-base text-fg">{message}</p>
    </Modal>
  )
}
