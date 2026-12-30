import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { CloudOff, Home, Unlink, Users, type LucideIcon } from 'lucide-react'
import { isSafariTab } from '../../../services/installHandoff'
import { visiblyBusy } from '../../../shared/logic/busy'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import EmptyState from '../../../shared/ui/EmptyState'
import Screen from '../../../shared/ui/Screen'
import OpenInAppHint from '../components/OpenInAppHint'
import { inviteFromHash } from '../logic/link'
import { joinGroup, type JoinResult } from '../storage/shareSync'

type Problem = Exclude<JoinResult['status'], 'joined' | 'alreadyIn'>

const PROBLEMS: Record<Problem, { icon: LucideIcon; text: string }> = {
  used: {
    icon: Unlink,
    text: 'מישהו אחר כבר הצטרף עם הקישור הזה, והוא מתאים לאדם אחד. בקש קישור חדש.',
  },
  cancelled: { icon: Unlink, text: 'הקישור הזה בוטל. בקש קישור חדש.' },
  notFound: { icon: Unlink, text: 'הקישור הזה לא פותח אף קבוצה. אולי היא נמחקה. בקש קישור חדש.' },
  unreachable: { icon: CloudOff, text: 'אין כרגע חיבור לשרת, ולכן עוד לא הצטרפת.' },
}

/** Where a group's link lands. Joins on a tap and not by itself, as the link is for one person. */
export default function JoinGroupScreen() {
  const navigate = useNavigate()
  // Stays in the address until the join is over, so a reload shows this again
  const invite = inviteFromHash(useLocation().hash)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [isJoining, setIsJoining] = useState(false)
  const shownInvite = useRef<string | null>(null)

  // Another link may open in the same tab
  useEffect(() => {
    shownInvite.current = invite
    setProblem(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
    return () => {
      shownInvite.current = null
    }
  }, [invite])

  async function join(link: string) {
    setIsJoining(true)
    const result = await visiblyBusy(joinGroup(link))
    setIsJoining(false)
    const isStillHere = shownInvite.current === link
    if ('groupId' in result) {
      toast.success(result.status === 'joined' ? 'הצטרפת לקבוצה' : 'אתה כבר בקבוצה הזו')
      // `replace` takes the link, and the secret in it, out of the history
      if (isStillHere) navigate(`/group/${result.groupId}/edit`, { replace: true })
    } else if (isStillHere) {
      setProblem(result.status)
    }
  }

  const homeButton = (
    <Button size="lg" fullWidth icon={Home} onClick={() => navigate('/', { replace: true })}>
      לדף הבית
    </Button>
  )

  function render(icon: LucideIcon, text: ReactNode, action: ReactNode, hint?: ReactNode) {
    return (
      <Screen>
        <EmptyState icon={icon}>{text}</EmptyState>
        {hint}
        <BottomBar>{action}</BottomBar>
      </Screen>
    )
  }

  if (!invite) return render(Unlink, 'הקישור לא שלם. בקש שישלחו לך אותו שוב.', homeButton)

  if (problem && problem !== 'unreachable') {
    return render(PROBLEMS[problem].icon, PROBLEMS[problem].text, homeButton)
  }

  return render(
    problem ? PROBLEMS[problem].icon : Users,
    problem
      ? PROBLEMS[problem].text
      : 'הזמינו אותך לקבוצה משותפת. תראה ותערוך הכול יחד עם מי שכבר בה: את החברים, את לוחות השמירה ואת השעות.',
    <Button size="lg" fullWidth loading={isJoining} onClick={() => void join(invite)}>
      {isJoining ? 'מצטרף...' : problem ? 'נסה שוב' : 'הצטרפות לקבוצה'}
    </Button>,
    isSafariTab() && <OpenInAppHint />,
  )
}
