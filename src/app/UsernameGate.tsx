import { useState } from 'react'
import { Lock } from 'lucide-react'
import Button from '../shared/ui/Button'
import { inputClass } from '../shared/ui/Field'
import Spinner from '../shared/ui/Spinner'
import { cn } from '../shared/ui/cn'
import { setUsername, getOrCreateDeviceId, isValidUsername } from '../services/userStorage'
import { readDeviceRegistration, registerDevice } from '../services/device'
import { pushLocalToCloud } from '../services/syncFromCloud'
import { getGroups } from '../features/groups/storage/groups'
import { getSchedules } from '../features/schedule/storage/schedules'

interface Props {
  /** Why a name is needed, when someone arrives for something specific. */
  intro?: string
  onConfirmed: () => void
}

type GateState = 'idle' | 'blocked'

export default function UsernameGate({
  intro = 'הזן שם משתמש כדי לגשת לאפליקציה',
  onConfirmed,
}: Props) {
  const [input, setInput] = useState('')
  const [validationError, setValidationError] = useState(false)
  const [gateState, setGateState] = useState<GateState>('idle')
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const isLoading = statusMessage !== null

  async function handleConfirm() {
    const trimmed = input.trim()
    if (!isValidUsername(trimmed)) {
      setValidationError(true)
      return
    }

    const username = trimmed.toLowerCase()
    const deviceId = getOrCreateDeviceId()

    setStatusMessage('בודק אם שם המשתמש פנוי...')

    const registered = await readDeviceRegistration(username)

    if (registered !== null && registered !== deviceId) {
      setStatusMessage(null)
      setGateState('blocked')
      return
    }

    if (registered === null) {
      setStatusMessage('רושם אותך במערכת...')
      await registerDevice(username, deviceId)
    }

    setUsername(trimmed)

    const hasLocalData = getGroups().length > 0 || getSchedules().length > 0
    if (hasLocalData) {
      setStatusMessage('שומר את הנתונים הקיימים שלך לענן, זה עלול לקחת רגע...')
      await pushLocalToCloud()
    }

    setStatusMessage(null)
    onConfirmed()
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') void handleConfirm()
  }

  if (gateState === 'blocked') {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-6">
        <div className="animate-fadein w-full max-w-xs rounded-2xl border border-line bg-surface px-6 py-8 text-center shadow-lg">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-danger-soft text-danger-text">
            <Lock aria-hidden className="h-6 w-6" />
          </span>
          <h2 className="mb-3 text-lg font-bold text-fg">גישה נחסמה</h2>
          <p className="mb-4 text-sm text-fg-muted">
            שם המשתמש <strong className="text-fg">{input.trim().toLowerCase()}</strong> כבר פעיל
            בהתקן אחר.
          </p>
          <p className="text-sm text-fg-muted">
            כדי לאפשר גישה מהתקן זה, מחק את המפתח{' '}
            <code className="rounded bg-surface-muted px-1">
              device:{input.trim().toLowerCase()}
            </code>{' '}
            מלוח הבקרה של Upstash / Vercel KV.
          </p>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setGateState('idle')}
            className="mt-6"
          >
            חזרה
          </Button>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-6">
        <div role="status" aria-label="טוען" className="mb-6 text-accent">
          <Spinner className="h-12 w-12" />
        </div>
        <p className="max-w-xs text-center text-base font-medium text-fg">{statusMessage}</p>
        <p className="mt-2 text-sm text-fg-muted">אנא המתן...</p>
      </div>
    )
  }

  return (
    <div className="fixed inset-x-0 bottom-[var(--keyboard)] top-0 z-50 flex flex-col overflow-y-auto bg-canvas px-6">
      <div className="my-auto flex flex-col items-center py-6">
        <img
          src="/app-icon.png"
          alt=""
          className="mb-4 h-20 w-20 rounded-2xl object-cover dark:brightness-0 dark:invert"
        />
        <h1 className="mb-2 text-2xl font-bold text-fg">רשימת שמירה</h1>
        <p className="mb-8 text-center text-sm text-fg-muted">{intro}</p>

        <div className="w-full max-w-xs">
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setValidationError(false)
            }}
            onKeyDown={handleKeyDown}
            placeholder="שם משתמש"
            autoFocus
            aria-label="שם משתמש"
            className={cn(inputClass, 'mb-3 min-h-[52px] rounded-2xl text-center')}
          />
          {validationError && (
            <p role="alert" className="mb-3 text-center text-sm text-danger-text">
              שם משתמש חייב להכיל לפחות 2 תווים ולא לכלול את התווים: * ? [ ] ^
            </p>
          )}
          <Button size="lg" fullWidth onClick={() => void handleConfirm()}>
            כניסה
          </Button>
        </div>
      </div>
    </div>
  )
}
