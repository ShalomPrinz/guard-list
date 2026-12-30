import { useState } from 'react'
import { LogOut, UserRound, Users } from 'lucide-react'
import { toast } from 'react-toastify'
import Button from '../../../shared/ui/Button'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import LinkShare from '../../../shared/ui/LinkShare'
import Modal from '../../../shared/ui/Modal'
import type { useSharedCollection } from '../hooks/useSharedCollection'
import { isSameUser, joinLinkUrl } from '../logic/collection'
import { SERVER_UNREACHABLE_MESSAGE, guestLinkUrl, joinInvitation } from '../logic/sharing'

interface Props {
  shared: ReturnType<typeof useSharedCollection>
  currentUser: string
  onCreate: () => void
  onLeft: () => void
  onClose: () => void
}

/** The join link, the guest form's link, who is in the collection, and leaving it. */
export default function ShareSheet({ shared, currentUser, onCreate, onLeft, onClose }: Props) {
  const { collection, loadingAction } = shared
  const [confirmLeave, setConfirmLeave] = useState(false)
  const origin = window.location.origin

  async function leave() {
    setConfirmLeave(false)
    if ((await shared.leave()) === 'unreachable') {
      toast.error(SERVER_UNREACHABLE_MESSAGE)
      return
    }
    toast.success('עזבת את האוסף המשותף')
    onLeft()
  }

  return (
    <>
      <Modal size="sheet" title="שיתוף ציטוטים" onClose={onClose}>
        <div className="flex flex-col gap-6">
          {collection ? (
            <LinkShare
              title="הזמנה לאוסף המשותף"
              description="מי שפותח את הקישור מצטרף: רואה את הציטוטים של כולם ומוסיף משלו."
              url={joinLinkUrl(origin, collection.token)}
              message={joinInvitation(joinLinkUrl(origin, collection.token))}
            />
          ) : (
            <section>
              <h3 className="text-base font-semibold text-fg">אוסף משותף</h3>
              <p className="mb-3 mt-1 text-sm text-fg-muted">
                כל החברים באוסף רואים את הציטוטים של כולם. מצטרפים בקישור שתשלח להם.
              </p>
              <Button
                icon={Users}
                fullWidth
                loading={loadingAction === 'create'}
                onClick={onCreate}
              >
                התחל אוסף משותף
              </Button>
            </section>
          )}

          <LinkShare
            title="טופס לאורחים"
            description="מי שפותח את הקישור שולח לך ציטוט, בלי להצטרף ובלי לראות את האוסף."
            url={guestLinkUrl(origin, currentUser)}
          />

          {collection && (
            <section aria-label="חברים באוסף">
              <h3 className="mb-1 text-base font-semibold text-fg">חברים באוסף</h3>
              <ul className="mb-3 divide-y divide-line">
                {collection.members.map((member) => (
                  <li key={member} className="flex min-h-11 items-center gap-3 text-base text-fg">
                    <UserRound aria-hidden className="h-5 w-5 shrink-0 text-fg-muted" />
                    <span className="truncate">{member}</span>
                    {isSameUser(member, currentUser) && (
                      <span className="text-sm text-fg-muted">(אתה)</span>
                    )}
                  </li>
                ))}
              </ul>
              <Button
                variant="ghost"
                icon={LogOut}
                fullWidth
                className="!text-danger-text"
                onClick={() => setConfirmLeave(true)}
                disabled={loadingAction !== null}
                loading={loadingAction === 'leave'}
              >
                עזוב את האוסף
              </Button>
            </section>
          )}
        </div>
      </Modal>

      {confirmLeave && (
        <ConfirmDialog
          message="לעזוב את האוסף המשותף? הציטוטים שלך יישארו גם אצלך וגם באוסף. הציטוטים של האחרים יוסרו מהמכשיר שלך."
          confirmLabel="עזיבה"
          onConfirm={() => void leave()}
          onCancel={() => setConfirmLeave(false)}
        />
      )}
    </>
  )
}
