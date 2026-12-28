import Button from '../../../shared/ui/Button'
import Modal from '../../../shared/ui/Modal'

interface Props {
  name: string
  station: string
  /** He is the station's only warrior. */
  only: boolean
  /** His is the station's last slot. */
  last: boolean
  /** Someone swapped out on this visit is free, though out of the draw. */
  canChoose: boolean
  onRemove: () => void
  onClose: () => void
}

/** Shown when a draw has no one to bring in: offers to take the warrior off the list instead. */
export default function NoOneModal(props: Props) {
  const { name, station, only, last, canChoose, onRemove, onClose } = props
  const message = only
    ? `${name} לבד ב${station}, ובלי מישהו במקומו העמדה תישאר ריקה, אז אי אפשר להוריד אותו.`
    : last
      ? `להוריד את ${name} מהרשימה? המשמרת שלו, האחרונה ב${station}, תרד.`
      : `להוריד את ${name} מהרשימה? מי שאחריו ב${station} יעלה משמרת אחת, והמשמרת האחרונה תרד.`
  return (
    <Modal
      onClose={onClose}
      title="אין מי שיחליף"
      footer={
        only ? (
          <Button variant="secondary" onClick={onClose} className="flex-1">
            סגירה
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} className="flex-1">
              ביטול
            </Button>
            <Button variant="danger" onClick={onRemove} className="flex-1">
              הורדה מהרשימה
            </Button>
          </>
        )
      }
    >
      <p className="mb-2 text-base text-fg-muted">
        {canChoose
          ? 'מי שהוחלף כאן לא חוזר בהגרלה, אבל אפשר לבחור אותו ב"בחירת חילוף".'
          : 'אין בבסיס לא משובצים שיכולים להיכנס במקומו.'}
      </p>
      <p className="text-base text-fg">{message}</p>
    </Modal>
  )
}
