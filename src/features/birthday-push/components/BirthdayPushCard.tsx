import type { ReactNode } from 'react'
import { isInstalledApp, isInstalledFromSafari } from '../../../services/installHandoff'
import Card from '../../../shared/ui/Card'
import Spinner from '../../../shared/ui/Spinner'
import Switch from '../../../shared/ui/Switch'
import { cn } from '../../../shared/ui/cn'
import { useGroups } from '../../groups/hooks/useGroups'
import { useBirthdayPush, type TurnOnFailure } from '../hooks/useBirthdayPush'
import { pushSupport, type PushSupport } from '../logic/support'

const LABEL = 'התראות על ימי הולדת'

const UNSUPPORTED: Record<Exclude<PushSupport, 'supported'>, string> = {
  iphoneTab:
    'באייפון ההתראות עובדות רק באפליקציה שבמסך הבית. כדי להוסיף אותה: כפתור השיתוף, ואז הוספה למסך הבית.',
  oldIphone:
    'באייפון ההתראות עובדות מגרסה iOS 16.4. אחרי עדכון של האייפון אפשר יהיה להפעיל אותן כאן.',
  unsupported: 'הדפדפן הזה לא תומך בהתראות. בטלפון אנדרואיד הן עובדות ב-Chrome.',
}

const FAILURES: Record<Exclude<TurnOnFailure, 'blocked'>, string> = {
  notAllowed: 'ההתראות לא הופעלו, כי הן לא אושרו. אפשר לנסות שוב ולאשר.',
  unreachable: 'ההתראות לא הופעלו, כי אין כרגע חיבור לשרת. נסה שוב.',
  failed: 'הדפדפן לא הצליח להפעיל את ההתראות. נסה שוב.',
}

function blockedText(): string {
  const where = isInstalledFromSafari()
    ? 'בהגדרות האייפון, בעדכונים של האפליקציה הזו'
    : isInstalledApp()
      ? 'בהגדרות הטלפון, בהתראות של האפליקציה הזו'
      : 'בהגדרות האתר הזה בדפדפן'
  return `ההתראות חסומות. אפשר לאשר אותן ${where}.`
}

/** The switch of this phone's birthday notifications, or why there is none; hidden until a birthday is filled in. */
export default function BirthdayPushCard() {
  const { isOn, isLeaving, switching, isBlocked, failure, toggle } = useBirthdayPush()
  const hasBirthdays = useGroups().some((g) => g.members.some((m) => m.details?.birthday))
  if (!hasBirthdays && !isOn && !switching) return null

  const support = pushSupport()
  const checked = switching ? switching === 'on' : isOn

  function renderWithoutSwitch(text: string) {
    return (
      <>
        <p className="py-2 text-sm font-medium text-fg">{LABEL}</p>
        <p className="text-sm text-fg-muted">{text}</p>
      </>
    )
  }

  function renderState(): ReactNode {
    if (switching) {
      return (
        <span className="flex items-center gap-2">
          <Spinner className="h-4 w-4" />
          {switching === 'on' ? 'מפעיל...' : 'מכבה...'}
        </span>
      )
    }
    if (isOn) return 'בבוקר יום ההולדת, מכל הקבוצות בטלפון הזה.'
    if (failure && failure !== 'blocked') return FAILURES[failure]
    if (isLeaving) return 'ההתראות כבויות. השמות והתאריכים יימחקו מהשרת כשיהיה חיבור.'
    return 'בבוקר יום ההולדת, מכל הקבוצות בטלפון הזה. השמות והתאריכים יישמרו בשרת.'
  }

  function renderBody() {
    if (support !== 'supported') return renderWithoutSwitch(UNSUPPORTED[support])
    if (isBlocked && !switching) return renderWithoutSwitch(blockedText())
    const isFailure = !switching && !isOn && failure !== null
    return (
      <>
        <Switch label={LABEL} checked={checked} onChange={toggle} />
        <p
          role={isFailure ? 'alert' : 'status'}
          className={cn('text-sm', isFailure ? 'text-danger-text' : 'text-fg-muted')}
        >
          {renderState()}
        </p>
      </>
    )
  }

  return <Card className="mt-5 pb-3 pt-1.5">{renderBody()}</Card>
}
