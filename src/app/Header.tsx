import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizard } from '../features/schedule/WizardContext'
import { useShortListWizard } from '../features/short-list/ShortListWizardContext'
import { getBirthdayPush } from '../features/birthday-push/storage/birthdayPush'
import { getUsername } from '../services/userStorage'
import { saveTheme, showTheme } from '../services/theme'
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Moon,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { visiblyBusy } from '../shared/logic/busy'
import Modal from '../shared/ui/Modal'
import Button from '../shared/ui/Button'
import IconButton from '../shared/ui/IconButton'
import ConfirmDialog from '../shared/ui/ConfirmDialog'
import {
  removeAllBackup,
  clearNoBackupFlag,
  getBackupSuspension,
  suspendBackupUntil,
  clearBackupSuspension,
} from '../services/backup'
import { syncFromCloud, pushLocalToCloud } from '../services/syncFromCloud'

type CloudAction = 'push' | 'sync' | 'remove' | 'reenable'

interface CloudStatus {
  tone: 'success' | 'failure' | 'warning'
  text: string
}

const STATUS_LOOK: Record<CloudStatus['tone'], { icon: LucideIcon; className: string }> = {
  success: { icon: CircleCheck, className: 'bg-success-soft text-success-text' },
  failure: { icon: CircleAlert, className: 'bg-danger-soft text-danger-text' },
  warning: { icon: Clock, className: 'bg-warning-soft text-warning-text' },
}

/** The outcome of the last menu action, large enough to read at a glance. */
function CloudStatusNotice({ status }: { status: CloudStatus }) {
  const { icon: Icon, className } = STATUS_LOOK[status.tone]
  return (
    <div
      role={status.tone === 'failure' ? 'alert' : 'status'}
      className={`animate-fadein flex items-start gap-3 rounded-2xl px-4 py-3.5 ${className}`}
    >
      <Icon aria-hidden className="mt-0.5 h-6 w-6 shrink-0" />
      <p className="text-base font-semibold leading-snug">{status.text}</p>
    </div>
  )
}

const retryHint = (button: string) => `לחץ שוב על "${button}" כדי לנסות שוב.`

export default function Header() {
  const navigate = useNavigate()
  const { resetSession } = useWizard()
  const { clearSession: clearShortListSession } = useShortListWizard()
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [showBackup, setShowBackup] = useState(false)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
  const [showReenableConfirm, setShowReenableConfirm] = useState(false)
  const [cloudAction, setCloudAction] = useState<CloudAction | null>(null)
  const [status, setStatus] = useState<CloudStatus | null>(null)
  // The items the last upload failed to send; the next upload sends only these. null: none pending.
  const [pendingUploads, setPendingUploads] = useState<string[] | null>(null)
  const [noBackup, setNoBackup] = useState(() => !!localStorage.getItem('noBackup'))
  const [suspendedUntil, setSuspendedUntil] = useState<number | null>(null)

  useEffect(() => {
    if (!noBackup) return
    void getBackupSuspension().then(setSuspendedUntil)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- intentional: effect must run only on mount to fetch backup suspension status once; re-running on noBackup change would cause redundant KV fetches

  function handleHome() {
    resetSession()
    clearShortListSession()
    navigate('/')
    // Already home, the tap still brings the page back to its top.
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function toggleTheme() {
    const theme = isDark ? 'light' : 'dark'
    showTheme(theme)
    saveTheme(theme)
    setIsDark(!isDark)
  }

  function openBackup() {
    setStatus(null)
    setShowBackup(true)
  }

  /** Runs one action of the menu, whose button says so meanwhile. */
  async function runCloudAction<T>(action: CloudAction, work: () => Promise<T>): Promise<T> {
    setCloudAction(action)
    setStatus(null)
    const result = await visiblyBusy(work())
    setCloudAction(null)
    return result
  }

  /** Uploads what an earlier upload left behind, or everything; returns whether all of it went through. */
  async function upload(): Promise<boolean> {
    const failed = await pushLocalToCloud(pendingUploads ?? undefined)
    setPendingUploads(failed.length > 0 ? failed : null)
    return failed.length === 0
  }

  async function handleRemoveBackup() {
    setShowRemoveConfirm(false)
    const removed = await runCloudAction('remove', async () => {
      if (!(await removeAllBackup())) return false
      // Fire-and-forget: must be called before localStorage.setItem('noBackup') so kvSet's guard passes
      void suspendBackupUntil(Date.now() + 24 * 60 * 60 * 1000)
      localStorage.setItem('noBackup', '1')
      return true
    })
    if (!removed) {
      setStatus({
        tone: 'failure',
        text: `הסרת הגיבוי נכשלה — הנתונים עדיין בענן. ${retryHint('הסר גיבוי')}`,
      })
      return
    }
    setNoBackup(true)
    setPendingUploads(null)
    setStatus({ tone: 'success', text: 'הגיבוי הוסר' })
  }

  async function handleSyncFromCloud() {
    localStorage.removeItem('synced')
    const synced = await runCloudAction('sync', syncFromCloud)
    setStatus(
      synced
        ? { tone: 'success', text: 'הסנכרון הושלם' }
        : {
            tone: 'failure',
            text: `הסנכרון נכשל — חלק מהנתונים לא נטענו מהענן. ${retryHint('סנכרן מהענן')}`,
          },
    )
  }

  async function handlePushToCloud() {
    const saved = await runCloudAction('push', upload)
    setStatus(
      saved
        ? { tone: 'success', text: 'הנתונים נשמרו' }
        : {
            tone: 'failure',
            text: `השמירה נכשלה — חלק מהנתונים לא נשמרו בענן. ${retryHint('שמור לענן')}`,
          },
    )
  }

  async function handleReenableBackup() {
    setShowReenableConfirm(false)
    const result = await runCloudAction('reenable', async () => {
      // Server-side guard: re-fetch from KV to prevent bypass via React DevTools
      const suspension = await getBackupSuspension()
      if (suspension !== null) return { suspension }
      localStorage.removeItem('noBackup')
      const flagCleared = await clearNoBackupFlag()
      void clearBackupSuspension()
      // The confirmation promises an upload; kvSet only writes once the flag above is gone.
      const uploaded = await upload()
      // With only the flag left, a retry has nothing to upload but still clears it.
      if (uploaded && !flagCleared) setPendingUploads([])
      return { reenabled: flagCleared && uploaded }
    })
    if (result.suspension !== undefined) {
      const hoursRemaining = Math.ceil((result.suspension - Date.now()) / (1000 * 60 * 60))
      setStatus({
        tone: 'warning',
        text: `גיבוי מושהה — ניתן להפעיל מחדש בעוד ${hoursRemaining} שעות`,
      })
      return
    }
    if (!result.reenabled) {
      setStatus({ tone: 'failure', text: `חידוש הגיבוי נכשל. ${retryHint('חדש גיבוי')}` })
      return
    }
    setPendingUploads(null)
    setNoBackup(false)
    setSuspendedUntil(null)
    setShowBackup(false)
  }

  /** The running action's button stays at full strength, with a spinner in place of its icon. */
  const busyProps = (action: CloudAction) => ({
    fullWidth: true,
    loading: cloudAction === action,
    className: cloudAction === action ? 'disabled:!opacity-100' : undefined,
  })

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-lg items-center gap-1 px-3 py-2">
          <button
            onClick={handleHome}
            aria-label="חזרה לדף הבית"
            className="flex min-h-11 shrink-0 grow items-center gap-2.5 rounded-xl px-1 transition-colors duration-150 active:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <img
              src="/app-icon.png"
              alt=""
              className="h-8 w-8 rounded-xl object-cover dark:brightness-0 dark:invert"
            />
            <span className="whitespace-nowrap text-lg font-bold text-fg">רשימת שמירה</span>
          </button>
          {getUsername() && (
            <span className="mx-1 min-w-0 truncate text-sm text-fg-muted">
              שלום, {getUsername()}
            </span>
          )}
          <IconButton icon={Cloud} label="גיבוי ענן" onClick={openBackup} />
          <IconButton
            icon={isDark ? Sun : Moon}
            label={isDark ? 'עבור למצב בהיר' : 'עבור למצב כהה'}
            onClick={toggleTheme}
          />
        </div>
      </header>

      {showBackup && (
        <Modal size="sheet" onClose={() => setShowBackup(false)} title="גיבוי נתונים">
          <div className="flex flex-col gap-3">
            {status && <CloudStatusNotice status={status} />}
            {noBackup && (
              <>
                <Button
                  variant="primary"
                  icon={CloudUpload}
                  {...busyProps('reenable')}
                  onClick={() => setShowReenableConfirm(true)}
                  disabled={suspendedUntil !== null || cloudAction !== null}
                >
                  {cloudAction === 'reenable' ? 'מחדש את הגיבוי...' : 'חדש גיבוי'}
                </Button>
                {suspendedUntil !== null && (
                  <p className="text-sm text-warning-text">
                    גיבוי מושהה — ניתן להפעיל מחדש בעוד{' '}
                    {Math.ceil((suspendedUntil - Date.now()) / (1000 * 60 * 60))} שעות
                  </p>
                )}
              </>
            )}

            <Button
              variant="secondary"
              icon={CloudDownload}
              {...busyProps('sync')}
              onClick={handleSyncFromCloud}
              disabled={cloudAction !== null || noBackup}
            >
              {cloudAction === 'sync' ? 'מסנכרן מהענן...' : 'סנכרן מהענן'}
            </Button>

            <Button
              variant="secondary"
              icon={CloudUpload}
              {...busyProps('push')}
              onClick={handlePushToCloud}
              disabled={cloudAction !== null || noBackup}
            >
              {cloudAction === 'push' ? 'שומר לענן...' : 'שמור לענן'}
            </Button>

            <Button
              variant="danger-soft"
              icon={CloudOff}
              {...busyProps('remove')}
              onClick={() => setShowRemoveConfirm(true)}
              disabled={cloudAction !== null}
            >
              {cloudAction === 'remove' ? 'מסיר את הגיבוי...' : 'הסר גיבוי'}
            </Button>
          </div>
        </Modal>
      )}

      {showRemoveConfirm && (
        <ConfirmDialog
          message={
            'למחוק את כל הנתונים מהענן? הנתונים יישארו במכשיר זה בלבד, והגיבוי יהיה מושהה למשך 24 שעות.' +
            (getBirthdayPush()?.on
              ? ' ההתראות על ימי הולדת יישארו פעילות, עם השמות והתאריכים שלהן בשרת.'
              : '')
          }
          onConfirm={handleRemoveBackup}
          onCancel={() => setShowRemoveConfirm(false)}
        />
      )}

      {showReenableConfirm && (
        <ConfirmDialog
          message="להפעיל מחדש את הגיבוי בענן? כל הנתונים בהתקן יעלו לענן."
          confirmLabel="הפעל"
          confirmVariant="primary"
          onConfirm={handleReenableBackup}
          onCancel={() => setShowReenableConfirm(false)}
        />
      )}
    </>
  )
}
