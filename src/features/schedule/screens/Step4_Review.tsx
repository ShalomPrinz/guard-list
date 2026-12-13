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
import StepIndicator from '../components/StepIndicator'
import ReviewStationCard from '../components/ReviewStationCard'
import ReviewCitationSection from '../components/ReviewCitationSection'

const defaultName = 'רשימת שמירה'

export default function Step4_Review() {
  const navigate = useNavigate()
  const { session, updateSession, updateStations } = useWizard()

  const [error, setError] = useState('')
  const review = useReviewStations(session, updateSession, updateStations, setError)
  const { stations } = review
  const citation = useReviewCitation(session)
  const group = useGroup(session?.groupId)
  const [scheduleName, setScheduleName] = useState(session?.scheduleName || defaultName)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  useEffect(() => {
    if (!session) navigate('/fallback')
  }, [session, navigate])
  if (!session) return null

  const groupMembers = group?.members ?? []

  function handleBack() {
    if (!session) return
    updateSession(durationSettings(stations))
    updateStations(toWizardStations(session.stations, stations))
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
      citationMode,
      citationId: resolved.citationId,
      ...durationSettings(stations),
    })

    navigate(`/schedule/${scheduleId}/result`)
  }

  return (
    <div className="animate-fadein mx-auto max-w-lg touch-pan-y px-4 py-6">
      <StepIndicator current={4} total={4} />
      <h1 className="mb-6 text-xl font-bold text-gray-900 dark:text-gray-100">סקירה ועריכה</h1>

      {/* Schedule name */}
      <div className="mb-4">
        <label className="mb-1 block text-sm text-gray-500 dark:text-gray-400">שם לוח השמירה</label>
        <input
          value={scheduleName}
          onChange={(e) => setScheduleName(e.target.value)}
          placeholder={defaultName}
          className="w-full rounded-xl bg-gray-100 px-4 py-2.5 text-gray-900 outline-none ring-1 ring-gray-300 focus:ring-blue-500 dark:bg-gray-800 dark:text-gray-100 dark:ring-gray-600"
        />
      </div>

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
      />

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-600 dark:bg-red-900/40 dark:text-red-300">
          {error}
        </p>
      )}

      {/* Navigation */}
      <div className="flex gap-3">
        <button
          onClick={handleBack}
          className="flex-1 rounded-2xl border border-gray-300 py-3 text-sm font-medium text-gray-700 active:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:active:bg-gray-800"
        >
          ← חזרה
        </button>
        <button
          onClick={handleCreate}
          className="flex-1 rounded-2xl bg-blue-600 py-3 text-sm font-semibold text-white active:bg-blue-700"
        >
          צור לוח שמירה ✓
        </button>
      </div>
    </div>
  )
}
