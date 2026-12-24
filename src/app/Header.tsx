import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizard } from '../features/schedule/WizardContext'
import { useShortListWizard } from '../features/short-list/ShortListWizardContext'
import { getUsername } from '../services/userStorage'
import { saveTheme } from '../services/theme'
import { Cloud, CloudDownload, CloudOff, CloudUpload, Moon, Sun } from 'lucide-react'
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

const MIN_BUSY_MS = 600 // so a quick action still shows that something happened

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export default function Header() {
  const navigate = useNavigate()
  const { resetSession } = useWizard()
  const { clearSession: clearShortListSession } = useShortListWizard()
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [showBackup, setShowBackup] = useState(false)
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false)
  const [showReenableConfirm, setShowReenableConfirm] = useState(false)
  const [cloudAction, setCloudAction] = useState<CloudAction | null>(null)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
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
  }

  function toggleTheme() {
    const newIsDark = !isDark
    document.documentElement.classList.toggle('dark', newIsDark)
    saveTheme(newIsDark ? 'dark' : 'light')
    setIsDark(newIsDark)
  }

  function openBackup() {
    setStatusMsg(null)
    setShowBackup(true)
  }

  /** Runs one action of the menu, whose button says so meanwhile. */
  async function runCloudAction(action: CloudAction, work: () => Promise<void>) {
    setCloudAction(action)
    setStatusMsg(null)
    await Promise.all([work(), wait(MIN_BUSY_MS)])
    setCloudAction(null)
  }

  async function handleRemoveBackup() {
    setShowRemoveConfirm(false)
    await runCloudAction('remove', async () => {
      await removeAllBackup()
      // Fire-and-forget: must be called before localStorage.setItem('noBackup') so kvSet's guard passes
      void suspendBackupUntil(Date.now() + 24 * 60 * 60 * 1000)
      localStorage.setItem('noBackup', '1')
    })
    setNoBackup(true)
    setStatusMsg('הגיבוי הוסר')
  }

  async function handleSyncFromCloud() {
    localStorage.removeItem('synced')
    await runCloudAction('sync', syncFromCloud)
    setStatusMsg('הסנכרון הושלם')
  }

  async function handlePushToCloud() {
    await runCloudAction('push', pushLocalToCloud)
    setStatusMsg('הנתונים נשמרו')
  }

  async function handleReenableBackup() {
    // Server-side guard: re-fetch from KV to prevent bypass via React DevTools
    const suspension = await getBackupSuspension()
    if (suspension !== null) {
      const hoursRemaining = Math.ceil((suspension - Date.now()) / (1000 * 60 * 60))
      setStatusMsg(`גיבוי מושהה — ניתן להפעיל מחדש בעוד ${hoursRemaining} שעות`)
      return
    }
    setShowReenableConfirm(false)
    await runCloudAction('reenable', async () => {
      localStorage.removeItem('noBackup')
      await clearNoBackupFlag()
      void clearBackupSuspension()
      // The confirmation promises an upload; kvSet only writes once the flag above is gone.
      await pushLocalToCloud()
    })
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
            className="flex min-h-11 shrink-0 grow items-center gap-2.5 rounded-xl px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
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
            {statusMsg && (
              <p
                role="status"
                className={`rounded-xl px-3 py-2 text-sm font-medium ${
                  statusMsg.includes('מושהה')
                    ? 'bg-warning-soft text-warning-text'
                    : 'bg-success-soft text-success-text'
                }`}
              >
                {statusMsg}
              </p>
            )}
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
          message="למחוק את כל הנתונים מהענן? הנתונים יישארו במכשיר זה בלבד, והגיבוי יהיה מושהה למשך 24 שעות."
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
