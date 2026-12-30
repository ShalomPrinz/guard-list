import Modal from './Modal'
import Button from './Button'

interface Props {
  message: string
  confirmLabel?: string
  confirmVariant?: 'danger' | 'primary'
  /** The confirmed action is running: the dialog stays, and nothing in it can be tapped. */
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  message,
  confirmLabel = 'מחיקה',
  confirmVariant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Modal
      onClose={() => !loading && onCancel()}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading} className="flex-1">
            ביטול
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading} className="flex-1">
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="me-10 text-base text-fg">{message}</p>
    </Modal>
  )
}
