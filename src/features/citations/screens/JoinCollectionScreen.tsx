import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { CloudOff, Unlink, Users } from 'lucide-react'
import { visiblyBusy } from '../../../shared/logic/busy'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import EmptyState from '../../../shared/ui/EmptyState'
import Screen from '../../../shared/ui/Screen'
import Spinner from '../../../shared/ui/Spinner'
import { useSharedCollection } from '../hooks/useSharedCollection'
import { tokenFromJoinHash } from '../logic/collection'
import type { CitationsLocationState } from './CitationsScreen'

type Problem = 'otherCollection' | 'notFound' | 'unreachable'

const SHARED_TAB: CitationsLocationState = { tab: 'shared' }

/** Where a join link lands: joins by itself and opens the shared citations, or says what is in the way. */
export default function JoinCollectionScreen() {
  const navigate = useNavigate()
  // The token stays in the address until the join is over, so a reload tries again.
  const token = tokenFromJoinHash(useLocation().hash)
  const { join } = useSharedCollection()
  const [problem, setProblem] = useState<Problem | null>(null)
  const triedToken = useRef<string | null>(null)
  const mounted = useRef(false)

  // `replace` takes the link, and the token in it, out of the history.
  const openCitations = () => navigate('/citations', { replace: true, state: SHARED_TAB })

  async function attempt(joinToken: string, { switchOver = false, isRetry = false } = {}) {
    setProblem(null)
    const joining = join(joinToken, { switchOver })
    const result = await (isRetry ? visiblyBusy(joining) : joining)
    // The user may have gone elsewhere, or opened another link, meanwhile.
    const stillHere = mounted.current && triedToken.current === joinToken
    if (result === 'joined' || result === 'alreadyHere') {
      toast.success(result === 'joined' ? 'הצטרפת לאוסף המשותף' : 'אתה כבר חבר באוסף הזה')
      if (stillHere) openCitations()
    } else if (stillHere) {
      setProblem(result)
    }
  }

  useEffect(() => {
    mounted.current = true
    window.scrollTo({ top: 0, behavior: 'instant' })
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (!token || triedToken.current === token) return
    triedToken.current = token
    void attempt(token)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one attempt per link, not per render
  }, [token])

  if (!token || problem === 'notFound') {
    return (
      <Screen>
        <EmptyState icon={Unlink}>
          {token
            ? 'הקישור הזה לא פותח אף אוסף. בקש מהחבר לשלוח קישור חדש.'
            : 'הקישור לא שלם. בקש מהחבר לשלוח אותו שוב.'}
        </EmptyState>
        <BottomBar>
          <Button size="lg" fullWidth onClick={openCitations}>
            לעמוד הציטוטים
          </Button>
        </BottomBar>
      </Screen>
    )
  }

  if (problem === 'unreachable') {
    return (
      <Screen>
        <EmptyState icon={CloudOff}>אין כרגע חיבור לשרת, ולכן עוד לא הצטרפת.</EmptyState>
        <BottomBar>
          <Button size="lg" fullWidth onClick={() => void attempt(token, { isRetry: true })}>
            נסה שוב
          </Button>
        </BottomBar>
      </Screen>
    )
  }

  if (problem === 'otherCollection') {
    return (
      <Screen>
        <EmptyState icon={Users}>
          אתה כבר חבר באוסף משותף אחר. אם תעבור לאוסף החדש, הציטוטים שלך יבואו איתך וגם יישארו באוסף
          הקודם, והציטוטים של האחרים ממנו יוסרו מהמכשיר שלך.
        </EmptyState>
        <BottomBar>
          <Button size="lg" variant="secondary" className="flex-1" onClick={openCitations}>
            הישאר
          </Button>
          <Button
            size="lg"
            className="flex-[2]"
            onClick={() => void attempt(token, { switchOver: true })}
          >
            עבור לאוסף החדש
          </Button>
        </BottomBar>
      </Screen>
    )
  }

  return (
    <Screen>
      <div
        role="status"
        className="flex grow flex-col items-center justify-center gap-4 text-base text-fg-muted"
      >
        <span className="text-accent">
          <Spinner className="h-10 w-10" />
        </span>
        מצטרף לאוסף המשותף...
      </div>
    </Screen>
  )
}
