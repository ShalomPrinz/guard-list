import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { DndContext, MeasuringStrategy } from '@dnd-kit/core'
import { useWizard } from '../WizardContext'
import {
  buildReviewSchedule,
  durationSettings,
  resolveCitation,
  toScheduleStations,
  toWizardStations,
} from '../logic/review'
import { groupAvailabilityError } from '../logic/stationForms'
import { useReviewStations, reviewCollisionDetection } from '../hooks/useReviewStations'
import { useReviewCitation } from '../hooks/useReviewCitation'
import { upsertSchedule } from '../storage/schedules'
import { recordShift } from '../../statistics/storage/statistics'
import { markCitationUsed, upsertCitation } from '../../citations/storage/citations'
import { saveCitationAuthorLink } from '../../citations/storage/citationAuthorLinks'
import { useGroup } from '../../groups/hooks/useGroups'
import { formatAuthorName } from '../../citations/logic/citations'
import { Check, ChevronDown, ChevronRight, Quote } from 'lucide-react'
import StepHeader from '../../../shared/ui/StepHeader'
import BottomBar from '../../../shared/ui/BottomBar'
import Button, { focusRing } from '../../../shared/ui/Button'
import { cn } from '../../../shared/ui/cn'
import Field from '../../../shared/ui/Field'
import Screen from '../../../shared/ui/Screen'
import ReviewStationCard from '../components/ReviewStationCard'
import ReviewCitationSection, { citationSectionId } from '../components/ReviewCitationSection'

const defaultName = 'רשימת שמירה'

export default function Step4_Review() {
  const navigate = useNavigate()
  const { session, updateSession, updateStations } = useWizard()

  const [error, setError] = useState('')
  const review = useReviewStations(session, updateSession, updateStations, setError)
  const { stations } = review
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

  const quoteText =
    citation.citationMode === 'manual' ? citation.quote.trim() : citation.selectedCitation?.text

  // Step 4 unmounts on Back and while the quote collection is open, so its edits go to the session first.
  function saveDraft() {
    if (!session) return
    updateSession({ scheduleName, ...citation.sessionDraft(), ...durationSettings(stations) })
    updateStations(toWizardStations(session.stations, stations))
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

    const hasParticipants = stations.some((st) => st.items.length > 0)
    if (!hasParticipants) {
      setError('יש להוסיף לפחות משתתף אחד')
      return
    }

    const isFirstSave = !session.createdScheduleId
    const scheduleId = session.createdScheduleId ?? crypto.randomUUID()
    const { citationMode, selectedCitation } = citation
    const resolved = resolveCitation(
      citationMode,
      selectedCitation,
      citation.quote,
      citation.quoteAuthor,
    )
    const scheduleStations = toScheduleStations(stations)

    upsertSchedule(
      buildReviewSchedule({
        id: scheduleId,
        name,
        createdAt: new Date().toISOString(),
        session,
        stations: scheduleStations,
        quote: resolved.quote,
        quoteAuthor: resolved.quoteAuthor,
      }),
    )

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

    if (isFirstSave) {
      for (const st of scheduleStations) {
        for (const p of st.participants) {
          recordShift(p.name, {
            scheduleId,
            scheduleName: name,
            stationName: st.stationName,
            date: p.date,
            startTime: p.startTime,
            endTime: p.endTime,
            durationMinutes: p.durationMinutes,
          })
        }
      }
    }

    updateSession({
      scheduleName: name,
      createdScheduleId: scheduleId,
      stations: toWizardStations(session.stations, stations),
      quote: resolved.quote,
      quoteAuthor: resolved.quoteAuthor,
      quoteMemberId: citationMode === 'manual' ? citation.manualLinkedMemberId : undefined,
      citationMode,
      citationId: resolved.citationId,
      ...durationSettings(stations),
    })

    navigate(`/schedule/${scheduleId}/result`)
  }

  return (
    <Screen className="touch-pan-y">
      <StepHeader
        step={4}
        total={4}
        title="סקירה ועריכה"
        subtitle="הקש על שם או על מספר הדקות כדי לשנות"
      />

      <Field
        label="שם לוח השמירה"
        value={scheduleName}
        onChange={(e) => setScheduleName(e.target.value)}
        placeholder={defaultName}
        className="mb-3"
      />

      {/* The quote sits after the stations, as in the message; this says what it is and jumps there */}
      <button
        type="button"
        onClick={() => document.getElementById(citationSectionId)?.scrollIntoView()}
        className={cn(
          'mb-5 flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-start text-sm text-fg-muted hover:bg-surface-muted active:bg-surface-muted',
          focusRing,
        )}
      >
        <Quote aria-hidden className="h-4 w-4 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate">
          {quoteText ? `ציטוט: ${quoteText}` : 'ללא ציטוט, הקש להוספה'}
        </span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0" />
      </button>

      {/* Stations */}
      <DndContext
        sensors={review.sensors}
        collisionDetection={reviewCollisionDetection}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={review.handleDragStart}
        onDragOver={review.handleDragOver}
        onDragEnd={review.handleDragEnd}
        onDragCancel={review.handleDragCancel}
      >
        <div className="mb-6 flex flex-col gap-4">
          {stations.map((st) => (
            <ReviewStationCard
              key={st.stationConfigId}
              station={st}
              onRename={review.handleRename}
              onDurationChange={review.handleDurationChange}
              onAdd={review.handleAdd}
              onTimingConfigChange={review.handleTimingConfigChange}
            />
          ))}
        </div>
      </DndContext>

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
