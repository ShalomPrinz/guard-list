import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Lock, Smartphone, type LucideIcon } from 'lucide-react'
import Button from '../shared/ui/Button'
import { inputClass } from '../shared/ui/Field'
import Spinner from '../shared/ui/Spinner'
import { cn } from '../shared/ui/cn'
import { setUsername, getOrCreateDeviceId, isValidUsername } from '../services/userStorage'
import { claimUsername } from '../services/device'
import {
  forgetHandedIdentity,
  isInstalledFromSafari,
  takeIdentity,
  takeShares,
} from '../services/installHandoff'
import { restoreAtLogin } from '../services/syncFromCloud'
import { getGroups } from '../features/groups/storage/groups'
import { getSchedules } from '../features/schedule/storage/schedules'

interface Props {
  /** Why a name is needed, when someone arrives for something specific. */
  intro?: string
  /** Shown under the form, for someone who may be in the wrong place. */
  hint?: ReactNode
  onConfirmed: () => void
}

type GateState = 'idle' | 'movable' | 'blocked'

/** Past this the app opens anyway, and the restore goes on behind it. */
const RESTORE_WAIT_MS = 20_000

const CHECKING = 'בודק את שם המשתמש...'
const INVALID_NAME = 'שם משתמש חייב להכיל לפחות 2 תווים ולא לכלול את התווים: * ? [ ] ^ \\'
const REFUSED_NAME = 'אי אפשר להשתמש בשם הזה. בחר שם משתמש אחר.'
const UNREACHABLE = 'אין כרגע חיבור לשרת. בדוק את האינטרנט ונסה שוב.'

function GateCard({
  icon: Icon,
  tone,
  title,
  children,
}: {
  icon: LucideIcon
  tone: string
  title: string
  children: ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-canvas px-6">
      <div className="animate-fadein w-full max-w-xs rounded-2xl border border-line bg-surface px-6 py-8 text-center shadow-lg">
        <span
          className={cn(
            'mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl',
            tone,
          )}
        >
          <Icon aria-hidden className="h-6 w-6" />
        </span>
        <h2 className="mb-3 text-lg font-bold text-fg">{title}</h2>
        {children}
      </div>
    </div>
  )
}

export default function UsernameGate({
  intro = 'הזן שם משתמש כדי לגשת לאפליקציה',
  hint,
  onConfirmed,
}: Props) {
  // The name an app just added from Safari was handed; it goes in by itself.
  const [handedName] = useState(takeIdentity)
  const [input, setInput] = useState(handedName ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [gateState, setGateState] = useState<GateState>('idle')
  const [statusMessage, setStatusMessage] = useState<string | null>(
    handedName === null ? null : CHECKING,
  )
  const [unreachable, setUnreachable] = useState(false)

  const isLoading = statusMessage !== null

  /** `move`: the person said this name, active on another device, is theirs. */
  async function handleConfirm(move = false) {
    const trimmed = input.trim()
    if (!isValidUsername(trimmed)) {
      setNameError(INVALID_NAME)
      return
    }

    setUnreachable(false)
    setStatusMessage(move ? 'מעביר את שם המשתמש למכשיר הזה...' : CHECKING)

    let claim
    try {
      claim = await claimUsername(trimmed, getOrCreateDeviceId(), move)
    } catch {
      // No answer is not a free name: stay here and let them press again.
      setStatusMessage(null)
      setUnreachable(true)
      return
    }

    if (claim === 'refused') {
      setStatusMessage(null)
      setGateState('idle')
      setNameError(REFUSED_NAME)
      return
    }

    if (claim === 'movable' || claim === 'blocked') {
      setStatusMessage(null)
      setGateState(claim)
      return
    }

    setUsername(trimmed)
    if (trimmed === handedName) takeShares()
    forgetHandedIdentity()

    const hasLocalData = getGroups().length > 0 || getSchedules().length > 0
    if (claim === 'connected' || hasLocalData) {
      setStatusMessage('מסנכרן את הנתונים שלך עם הענן, זה עלול לקחת רגע...')
      await Promise.race([
        restoreAtLogin(),
        new Promise((resolve) => setTimeout(resolve, RESTORE_WAIT_MS)),
      ])
    }

    setStatusMessage(null)
    onConfirmed()
  }

  const handedClaimStarted = useRef(false)
  useEffect(() => {
    if (handedName === null || handedClaimStarted.current) return
    handedClaimStarted.current = true
    void handleConfirm()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount, with the handed name
  }, [])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') void handleConfirm()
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

  const shownName = <strong className="text-fg">{input.trim().toLowerCase()}</strong>
  const unreachableNotice = unreachable && (
    <p role="alert" className="mb-3 text-center text-sm text-danger-text">
      {UNREACHABLE}
    </p>
  )

  function backToName() {
    setUnreachable(false)
    setGateState('idle')
  }

  if (gateState === 'movable') {
    return (
      <GateCard icon={Smartphone} tone="bg-accent-soft text-accent-text" title="זה שם המשתמש שלך?">
        <p className="mb-3 text-sm text-fg-muted">השם {shownName} כבר פעיל במכשיר אחר.</p>
        <p className="mb-6 text-sm text-fg-muted">
          אם הוא שלך, אפשר להעביר אותו למכשיר הזה פעם אחת בלבד, יחד עם הנתונים שגובו.
        </p>
        {unreachableNotice}
        <Button fullWidth onClick={() => void handleConfirm(true)}>
          כן, זה השם שלי
        </Button>
        <Button variant="secondary" fullWidth onClick={backToName} className="mt-3">
          לא, חזרה
        </Button>
      </GateCard>
    )
  }

  if (gateState === 'blocked') {
    return (
      <GateCard icon={Lock} tone="bg-danger-soft text-danger-text" title="גישה נחסמה">
        <p className="text-sm text-fg-muted">
          השם {shownName} כבר פעיל במכשיר אחר. אפשר להיכנס עם שם משתמש אחר.
        </p>
        {isInstalledFromSafari() && handedName === null && (
          <p className="mt-3 text-sm text-fg-muted">
            זה השם שלך ב-Safari? פתח שם את האתר, מחק את הסמל הזה ממסך הבית והוסף אותו שוב, והשם
            יעבור איתו.
          </p>
        )}
        <Button variant="secondary" fullWidth onClick={backToName} className="mt-6">
          חזרה
        </Button>
      </GateCard>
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
              setNameError(null)
              setUnreachable(false)
            }}
            onKeyDown={handleKeyDown}
            placeholder="שם משתמש"
            autoFocus
            aria-label="שם משתמש"
            className={cn(inputClass, 'mb-3 min-h-[52px] rounded-2xl text-center')}
          />
          {nameError && (
            <p role="alert" className="mb-3 text-center text-sm text-danger-text">
              {nameError}
            </p>
          )}
          {unreachableNotice}
          <Button size="lg" fullWidth onClick={() => void handleConfirm()}>
            כניסה
          </Button>
          {hint && <div className="mt-8">{hint}</div>}
        </div>
      </div>
    </div>
  )
}
