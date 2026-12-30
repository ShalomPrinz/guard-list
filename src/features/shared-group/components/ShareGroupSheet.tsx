import { useState } from 'react'
import { ClipboardPaste, Link2, RefreshCw, UserRound } from 'lucide-react'
import { toast } from 'react-toastify'
import { isInstalledApp } from '../../../services/installHandoff'
import { getUsername } from '../../../services/userStorage'
import { useRetry } from '../../../shared/hooks/useRetry'
import { visiblyBusy } from '../../../shared/logic/busy'
import type { Group } from '../../../shared/types'
import Button from '../../../shared/ui/Button'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import LinkShare from '../../../shared/ui/LinkShare'
import Modal from '../../../shared/ui/Modal'
import ServerUnreachableNotice from '../../../shared/ui/ServerUnreachableNotice'
import { useSharedGroup } from '../hooks/useSharedGroup'
import { groupInvitation, groupLinkUrl } from '../logic/link'
import PasteLinkModal from './PasteLinkModal'

interface Props {
  group: Group
  onClose: () => void
}

/** Shares the group by a link for one person, and says who is in it. */
export default function ShareGroupSheet({ group, onClose }: Props) {
  const shared = useSharedGroup(group.id)
  const { isShared, isOut, isStuck, others, invite } = shared
  const [isMaking, setIsMaking] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const [confirm, setConfirm] = useState<'renew' | 'shareAgain' | null>(null)
  const [isPasting, setIsPasting] = useState(false)
  const { retrying, retry } = useRetry(shared.sync)

  // One that is being replaced, or that couldn't be, isn't to be sent
  const link = isMaking || hasFailed ? undefined : invite

  async function makeLink(renew = false) {
    setConfirm(null)
    setIsMaking(true)
    const result = await visiblyBusy(shared.makeInvite({ renew }))
    setIsMaking(false)
    setHasFailed(result === 'unreachable')
    if (renew && typeof result === 'object') toast.success('הקישור החדש מוכן, והקודם בוטל')
  }

  if (isPasting) return <PasteLinkModal onClose={onClose} />

  /** For a phone that only a link connects: how to get one, and where to put it. */
  function renderDisconnected(text: string) {
    return (
      <>
        <p className="text-base text-fg">{text}</p>
        {isInstalledApp() && (
          <Button icon={ClipboardPaste} fullWidth onClick={() => setIsPasting(true)}>
            הצטרפות עם קישור
          </Button>
        )}
      </>
    )
  }

  function renderBody() {
    if (isOut) {
      return renderDisconnected(
        'הטלפון הזה כבר לא מחובר לקבוצה המשותפת. הכול נשאר כאן, אבל שינויים לא עוברים. כדי להתחבר שוב, בקש קישור חדש ממי שבקבוצה.',
      )
    }
    if (!isShared && group.shared) {
      return (
        <>
          {renderDisconnected(
            'הקבוצה הזו כבר משותפת, אבל הטלפון הזה עוד לא מחובר אליה. בקש קישור חדש ממי שבקבוצה.',
          )}
          <Button
            variant="ghost"
            fullWidth
            loading={isMaking}
            onClick={() => setConfirm('shareAgain')}
            className="!text-accent-text"
          >
            אין ממי לבקש?
          </Button>
        </>
      )
    }
    return (
      <>
        {!isShared && (
          <p className="text-base text-fg">
            מי שתשלח לו קישור יראה ויערוך הכול כמוך: את החברים והפרטים שלהם, את לוחות השמירה ואת
            השעות. הקבוצות האחרות שלך יישארו רק אצלך.
          </p>
        )}
        {link && (
          <div>
            <LinkShare
              title="קישור להצטרפות"
              description="הקישור מתאים לאדם אחד בלבד."
              url={groupLinkUrl(window.location.origin, link)}
              message={groupInvitation(group.name, groupLinkUrl(window.location.origin, link))}
            />
            <Button
              variant="ghost"
              icon={RefreshCw}
              fullWidth
              onClick={() => setConfirm('renew')}
              className="mt-2 !text-accent-text"
            >
              קישור חדש במקום הזה
            </Button>
          </div>
        )}
        {!link && !hasFailed && (
          <Button
            variant={others.length > 0 ? 'secondary' : 'primary'}
            icon={Link2}
            fullWidth
            loading={isMaking}
            onClick={() => void makeLink()}
            className="order-last"
          >
            {isMaking ? 'מכין קישור...' : others.length > 0 ? 'הזמנת עוד מישהו' : 'יצירת קישור'}
          </Button>
        )}
        {others.length > 0 && (
          <section aria-label="מי בקבוצה">
            <h3 className="text-base font-semibold text-fg">מי בקבוצה</h3>
            <ul className="divide-y divide-line">
              {[getUsername() ?? '', ...others].map((name, i) => (
                <li key={name} className="flex min-h-11 items-center gap-3 text-base text-fg">
                  <UserRound aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
                  <span className="truncate">{name}</span>
                  {i === 0 && <span className="text-sm text-fg-muted">(אתה)</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </>
    )
  }

  function renderNotice() {
    if (hasFailed) {
      return (
        <ServerUnreachableNotice retrying={isMaking} onRetry={() => void makeLink()}>
          אין כרגע חיבור לשרת, ולכן לא נוצר קישור.
        </ServerUnreachableNotice>
      )
    }
    if (!isStuck && !retrying) return null
    return (
      <ServerUnreachableNotice retrying={retrying} onRetry={retry}>
        אין כרגע חיבור לשרת. השינויים שלך ממתינים כאן ויעברו כשהוא יחזור.
      </ServerUnreachableNotice>
    )
  }

  return (
    <>
      <Modal size="sheet" title="שיתוף הקבוצה" onClose={onClose}>
        {renderNotice()}
        <div className="flex flex-col gap-5">{renderBody()}</div>
      </Modal>

      {confirm === 'renew' && (
        <ConfirmDialog
          message="ליצור קישור חדש? הקישור הקודם יפסיק לעבוד."
          confirmLabel="קישור חדש"
          confirmVariant="primary"
          onConfirm={() => void makeLink(true)}
          onCancel={() => setConfirm(null)}
        />
      )}
      {confirm === 'shareAgain' && (
        <ConfirmDialog
          message="לשתף את הקבוצה מחדש? אם מישהו כבר נמצא בקבוצה, שינויים לא יעברו בינך לבינו עד שיצטרף בקישור החדש."
          confirmLabel="שיתוף מחדש"
          confirmVariant="primary"
          onConfirm={() => void makeLink()}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  )
}
