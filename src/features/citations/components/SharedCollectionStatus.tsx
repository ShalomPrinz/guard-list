import { toast } from 'react-toastify'
import Button from '../../../shared/ui/Button'
import Spinner from '../../../shared/ui/Spinner'
import { useRetry } from '../../../shared/hooks/useRetry'
import type { useSharedCollection } from '../hooks/useSharedCollection'
import { SERVER_UNREACHABLE_MESSAGE } from '../logic/sharing'
import ServerUnreachableNotice from '../../../shared/ui/ServerUnreachableNotice'

function membersText(count: number): string {
  if (count > 1) return `${count} חברים באוסף`
  return 'רק אתה באוסף כרגע. הקישור להצטרפות נמצא ב״שיתוף״.'
}

/** Above the shared list: who is in, whether it is up to date, and what to do when it can't be. */
export default function SharedCollectionStatus({
  shared,
}: {
  shared: ReturnType<typeof useSharedCollection>
}) {
  const { collection, awaitingMove, syncStatus, loadingAction } = shared
  const { retrying, retry } = useRetry(shared.sync)

  async function rejoin(token: string) {
    const result = await shared.join(token)
    if (result === 'unreachable') toast.error(SERVER_UNREACHABLE_MESSAGE)
    else if (result === 'notFound') toast.error('האוסף הזה כבר לא קיים')
  }

  async function leave() {
    if ((await shared.leave()) === 'unreachable') toast.error(SERVER_UNREACHABLE_MESSAGE)
  }

  // The notice stays through its own retry, so its button can say that one is running.
  if (syncStatus === 'unreachable' || (retrying && syncStatus === 'syncing')) {
    return (
      <ServerUnreachableNotice retrying={retrying} onRetry={retry}>
        אין כרגע חיבור לשרת. מוצגים הציטוטים השמורים במכשיר.
      </ServerUnreachableNotice>
    )
  }

  if (collection && syncStatus === 'notMember') {
    return (
      <div role="status" className="animate-fadein mb-4 rounded-2xl bg-warning-soft p-4">
        <p className="mb-3 text-sm text-warning-text">
          אתה כבר לא רשום באוסף המשותף, ולכן שינויים לא עוברים בינך לבין האחרים.
        </p>
        <div className="flex gap-3">
          <Button
            variant="secondary"
            onClick={() => void leave()}
            disabled={loadingAction !== null}
            loading={loadingAction === 'leave'}
            className="flex-1"
          >
            עזיבה
          </Button>
          <Button
            onClick={() => void rejoin(collection.token)}
            disabled={loadingAction !== null}
            loading={loadingAction === 'join'}
            className="flex-1"
          >
            הצטרף שוב
          </Button>
        </div>
      </div>
    )
  }

  // One line that is always there, so a sync that starts or ends moves nothing below it.
  return (
    <p className="mb-4 flex min-h-5 items-center justify-between gap-3 text-sm text-fg-muted">
      <span>
        {awaitingMove
          ? 'הקבוצה שלך עוברת לאוסף המשותף החדש'
          : membersText(collection?.members.length ?? 0)}
      </span>
      {syncStatus === 'syncing' && (
        <span role="status" className="flex shrink-0 items-center gap-2">
          <Spinner />
          מתעדכן...
        </span>
      )}
    </p>
  )
}
