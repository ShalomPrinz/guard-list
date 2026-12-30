import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWizard } from '../WizardContext'
import {
  buildReviewSchedule,
  buildReviewStations,
  resolveCitation,
  toScheduleStations,
} from '../logic/review'
import { groupAvailabilityError } from '../logic/stationForms'
import { useReviewCitation } from '../hooks/useReviewCitation'
import { getScheduleById, upsertSchedule } from '../storage/schedules'
import { recordScheduleShifts } from '../../statistics/storage/statistics'
import { markCitationUsed, upsertCitation } from '../../citations/storage/citations'
import { saveCitationAuthorLink } from '../../citations/storage/citationAuthorLinks'
import { useGroup } from '../../groups/hooks/useGroups'
import { formatAuthorName } from '../../citations/logic/citations'
import { Check, ChevronRight } from 'lucide-react'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import Field from '../../../shared/ui/Field'
import { playGlow } from '../../../shared/ui/glow'
import Screen from '../../../shared/ui/Screen'
import ReviewCitationSection from '../components/ReviewCitationSection'

const defaultName = 'רשימת שמירה'

export default function Step4_Review() {
  const navigate = useNavigate()
  const { session, updateSession } = useWizard()

  const [error, setError] = useState('')
  const group = useGroup(session?.groupId)
  const groupMembers = group?.members ?? []
  const citation = useReviewCitation(session, groupMembers)
  const [scheduleName, setScheduleName] = useState(session?.scheduleName || defaultName)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  useEffect(() => {
    if (!session) navigate('/fallback')
  }, [session, navigate])
  if (!session) return null

  // Step 4 unmounts on Back and while the quote collection is open, so its edits go to the session first.
  function saveDraft() {
    updateSession({ scheduleName, ...citation.sessionDraft() })
  }

  function handleBack() {
    saveDraft()
    navigate('/schedule/new/step3')
  }

  function handleCreate() {
    if (!session) return
    const name = scheduleName.trim() || defaultName

    const availabilityError = groupAvailabilityError(group)
    if (availabilityError) {
      setError(availabilityError)
      return
    }

    if (session.stations.every((st) => st.participants.length === 0)) {
      setError('יש להוסיף לפחות משתתף אחד')
      return
    }

    // A list deleted meanwhile is saved as a new one: in a shared group a deleted id never comes back
    const saved = session.createdScheduleId && getScheduleById(session.createdScheduleId)
    const scheduleId = saved ? saved.id : crypto.randomUUID()
    const { citationMode, selectedCitation } = citation
    const resolved = resolveCitation(
      citationMode,
      selectedCitation,
      citation.quote,
      citation.quoteAuthor,
    )
    const schedule = buildReviewSchedule({
      id: scheduleId,
      name,
      createdAt: new Date().toISOString(),
      session,
      stations: toScheduleStations(buildReviewStations(session)),
      quote: resolved.quote,
      quoteAuthor: resolved.quoteAuthor,
    })

    upsertSchedule(schedule)
    recordScheduleShifts(schedule)

    // Mark DB citation as used (idempotent — storage helper guards duplicates)
    if (resolved.citationId) {
      markCitationUsed(resolved.citationId, scheduleId)
    }

    if (citationMode === 'manual' && resolved.quote) {
      const formattedAuthor = resolved.quoteAuthor ? formatAuthorName(resolved.quoteAuthor) : ''
      if (citation.saveToCollection) {
        upsertCitation({
          id: crypto.randomUUID(),
          text: resolved.quote,
          author: formattedAuthor,
          usedInListIds: [scheduleId],
        })
      }
      if (citation.manualLinkedMemberId && formattedAuthor) {
        saveCitationAuthorLink(formattedAuthor, citation.manualLinkedMemberId)
      }
    }

    updateSession({
      scheduleName: name,
      createdScheduleId: scheduleId,
      quote: resolved.quote,
      quoteAuthor: resolved.quoteAuthor,
      quoteMemberId: citationMode === 'manual' ? citation.manualLinkedMemberId : undefined,
      citationMode,
      citationId: resolved.citationId,
    })

    navigate(`/schedule/${scheduleId}/result`)
    playGlow()
  }

  return (
    <Screen>
      <StepHeader step={4} total={4} title="שם וציטוט" />

      <Field
        label="שם לוח השמירה"
        value={scheduleName}
        onChange={(e) => setScheduleName(e.target.value)}
        placeholder={defaultName}
        className="mb-5"
      />

      <ReviewCitationSection
        citation={citation}
        groupMembers={groupMembers}
        updateSession={updateSession}
        saveDraft={saveDraft}
      />

      <BottomBar error={error}>
        <Button
          variant="secondary"
          size="lg"
          icon={ChevronRight}
          className="flex-1"
          onClick={handleBack}
        >
          חזרה
        </Button>
        <Button size="lg" icon={Check} className="flex-[2]" onClick={handleCreate}>
          צור לוח שמירה
        </Button>
      </BottomBar>
    </Screen>
  )
}
