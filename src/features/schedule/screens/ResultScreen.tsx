import { useState, useRef, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { updateScheduleName, updateScheduleCustomText } from '../storage/schedules'
import { useListGone } from '../hooks/useListGone'
import { useSchedule } from '../hooks/useSchedules'
import { getGroupById } from '../../groups/storage/groups'
import { useGroup } from '../../groups/hooks/useGroups'
import { useNewsOnOpening } from '../../shared-group/hooks/useSharedGroup'
import { formatScheduleForWhatsApp } from '../logic/generateSchedule'
import { contentKey } from '../logic/listContent'
import { countUnassigned } from '../logic/orderBoard'
import { keepSavedShifts } from '../logic/review'
import { formatDate } from '../../../shared/logic/formatting'
import { useWizard, DEFAULT_TIME_CONFIG } from '../WizardContext'
import { useShortListWizard } from '../../short-list/ShortListWizardContext'
import { sessionFromSchedule } from '../../short-list/logic/nameDraw'
import { ChevronLeft, ChevronRight, Link2, Pencil, Repeat } from 'lucide-react'
import Modal from '../../../shared/ui/Modal'
import Button from '../../../shared/ui/Button'
import NotFound from '../../../shared/ui/NotFound'
import ShareBar from '../../../shared/ui/ShareBar'
import WhatsAppPreview from '../../../shared/ui/WhatsAppPreview'
import { inputClass } from '../../../shared/ui/Field'
import Screen from '../../../shared/ui/Screen'
import type { WizardSession, Schedule } from '../../../shared/types'

function buildSessionFromSchedule(schedule: Schedule): WizardSession {
  const group = getGroupById(schedule.groupId)
  const firstParticipant = schedule.stations[0]?.participants[0]
  const startTime = firstParticipant?.startTime ?? DEFAULT_TIME_CONFIG.startTime
  const fixedDurationMinutes = firstParticipant?.durationMinutes
  const session: WizardSession = {
    mode: schedule.parentScheduleId ? 'continue' : 'new',
    parentScheduleId: schedule.parentScheduleId,
    groupId: schedule.groupId,
    groupName: group?.name ?? schedule.name,
    stations: schedule.stations.map((st) => ({
      config: { id: st.stationConfigId, name: st.stationName, type: 'time-based' as const },
      participants: st.participants.map((p) => ({ name: p.name })),
      startTime: st.participants[0]?.startTime ?? startTime,
      startDate: st.participants[0]?.date ?? schedule.date,
    })),
    timeConfig: schedule.timeConfig ?? {
      ...DEFAULT_TIME_CONFIG,
      startTime,
      fixedDurationMinutes,
      unevenMode: schedule.unevenDistributionMode,
      // An hour saved without its times ended with a whole shift, which an exact end would cut short
      limit: schedule.roundLimit?.by === 'hour' ? undefined : schedule.roundLimit,
      commandersOut: schedule.commandersOut,
      commanderGuards: schedule.commanderGuards,
    },
    scheduleName: schedule.name,
    date: schedule.date,
    createdScheduleId: schedule.id,
    quote: schedule.quote,
    quoteAuthor: schedule.quoteAuthor,
  }
  return keepSavedShifts(session, schedule.stations)
}

export default function ResultScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const { session, initSession } = useWizard()
  const { session: shortListSession, setSession: setShortListSession } = useShortListWizard()

  const schedule = useSchedule(scheduleId)
  const group = useGroup(schedule?.groupId)
  useListGone(schedule !== undefined)
  useNewsOnOpening(schedule?.groupId)
  // The name being typed, beside the one it was opened with; otherwise the saved one shows
  const [nameEdit, setNameEdit] = useState<{ from: string; to: string } | null>(null)
  const [showUniteModal, setShowUniteModal] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editedContent, setEditedContent] = useState('')
  const [editDraft, setEditDraft] = useState('')
  // Asks first when a hand-edited text would be lost: before editing the list or swapping a warrior
  const [guardFor, setGuardFor] = useState<'edit' | 'swap' | null>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  if (!schedule) {
    return <NotFound message="לוח שמירה לא נמצא." onHome={() => navigate('/')} />
  }

  // Build WhatsApp text using current (possibly edited) name
  const name = nameEdit?.to ?? schedule.name
  const displaySchedule = { ...schedule, name }
  const whatsappText = formatScheduleForWhatsApp(displaySchedule)
  const displayedText = schedule.customWhatsAppText ?? whatsappText
  const unassigned = countUnassigned(schedule.stations, group?.members ?? [], schedule)

  function commitName() {
    if (!schedule || !nameEdit) return
    const trimmed = nameEdit.to.trim()
    setNameEdit(null)
    if (trimmed && trimmed !== nameEdit.from) updateScheduleName(schedule.id, trimmed)
  }

  function handleAcceptEdit() {
    if (!schedule) return
    updateScheduleCustomText(schedule.id, editDraft)
    setIsEditing(false)
  }

  function handleRevertToOriginal() {
    if (!schedule) return
    updateScheduleCustomText(schedule.id, undefined)
  }

  function handleBack() {
    if (!schedule) return
    if (schedule.customWhatsAppText) {
      setGuardFor('edit')
      return
    }
    doBack()
  }

  function handleSwap() {
    if (!schedule) return
    if (schedule.customWhatsAppText) {
      setGuardFor('swap')
      return
    }
    navigate(`/schedule/${schedule.id}/swap`)
  }

  function doBack() {
    if (!schedule) return
    // A session left over from another list would open, and overwrite, that list instead
    if (schedule.createdFromShortList) {
      if (shortListSession?.createdScheduleId !== schedule.id) {
        const shortListSess = sessionFromSchedule(schedule, getGroupById(schedule.groupId))
        if (shortListSess) {
          setShortListSession(shortListSess)
        }
      }
      navigate('/short-list/step2')
    } else {
      if (session?.createdScheduleId !== schedule.id) {
        initSession(buildSessionFromSchedule(schedule))
      }
      navigate('/schedule/new/step4')
    }
  }

  return (
    <Screen>
      {/* Header — inline-editable round name */}
      <div className="mb-3">
        {nameEdit ? (
          <input
            ref={nameInputRef}
            aria-label="שם הסבב"
            value={nameEdit.to}
            onChange={(e) => setNameEdit({ ...nameEdit, to: e.target.value })}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName()
              if (e.key === 'Escape') setNameEdit(null)
            }}
            autoFocus
            className={`${inputClass} text-xl font-bold`}
          />
        ) : (
          <button
            onClick={() => {
              setNameEdit({ from: schedule.name, to: schedule.name })
              setTimeout(() => nameInputRef.current?.select(), 0)
            }}
            className="-mx-2 flex min-h-11 max-w-full items-center gap-2 rounded-xl px-2 text-start text-xl font-bold text-fg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            title="לחץ לשינוי שם"
          >
            <span className="min-w-0 break-words">{name}</span>
            <Pencil aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
          </button>
        )}
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-fg-muted">{formatDate(schedule.date)}</p>
          {/* Back — navigates based on how the schedule was created */}
          <Button
            variant="ghost"
            icon={ChevronRight}
            onClick={handleBack}
            className="-me-2 !text-accent-text"
          >
            חזרה לעריכה
          </Button>
        </div>
      </div>

      {/* A short list has no step that places warriors, so it has no swap either */}
      {!schedule.createdFromShortList && (
        <Button
          variant="ghost"
          iconEnd={ChevronLeft}
          onClick={handleSwap}
          className="-ms-2 mb-1 self-start !px-2 !text-accent-text"
        >
          {unassigned === 0
            ? 'להחליף מישהו?'
            : `להחליף מישהו? · ${unassigned === 1 ? 'יש אחד לא משובץ' : `יש ${unassigned} לא משובצים`}`}
        </Button>
      )}

      {isEditing && contentKey(schedule) !== editedContent && (
        <p role="status" className="animate-fadein mb-2 text-sm text-warning-text">
          הלוח השתנה בינתיים בטלפון אחר. אישור ישמור את הטקסט שלך במקום השינוי.
        </p>
      )}
      <WhatsAppPreview
        caption="תצוגה מקדימה - כך זה ייראה בוואצאפ"
        text={displayedText}
        isEditing={isEditing}
        editDraft={editDraft}
        onEditDraftChange={setEditDraft}
        isCustomized={Boolean(schedule.customWhatsAppText)}
        onStartEdit={() => {
          setEditDraft(displayedText)
          setEditedContent(contentKey(schedule))
          setIsEditing(true)
        }}
        onConfirmEdit={handleAcceptEdit}
        onCancelEdit={() => setIsEditing(false)}
        onRevert={handleRevertToOriginal}
      />

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          icon={Repeat}
          onClick={() => navigate(`/schedule/${schedule.id}/continue`)}
        >
          המשך סבב
        </Button>
        {/* Unite lists — available on every schedule */}
        <Button
          variant="secondary"
          icon={Link2}
          onClick={() => {
            if (schedule.parentScheduleId) {
              setShowUniteModal(true)
            } else {
              navigate(`/schedule/${schedule.id}/unite-picker`)
            }
          }}
        >
          איחוד רשימות
        </Button>
      </div>

      {/* Modal — continued round union target selection */}
      {showUniteModal && (
        <Modal size="sheet" onClose={() => setShowUniteModal(false)} title="בחר רשימה לאיחוד">
          <div className="flex flex-col gap-3">
            <Button
              fullWidth
              onClick={() => {
                setShowUniteModal(false)
                navigate(`/schedule/${schedule.id}/unite/${schedule.parentScheduleId}`)
              }}
            >
              איחוד עם הרשימה הקודמת
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setShowUniteModal(false)
                navigate(`/schedule/${schedule.id}/unite-picker`)
              }}
            >
              איחוד עם רשימה אחרת
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setShowUniteModal(false)}>
              ביטול
            </Button>
          </div>
        </Modal>
      )}

      {/* Guard modal — shown when custom text exists */}
      {guardFor && (
        <Modal
          onClose={() => setGuardFor(null)}
          title={guardFor === 'edit' ? 'עריכת רשימה שנערכה ידנית' : 'החלפה ברשימה שנערכה ידנית'}
        >
          <p className="mb-5 text-base text-fg-muted">
            {guardFor === 'edit'
              ? 'ערכת את הרשימה ידנית ולא ניתן להשתמש בגרסה זו לעריכת הרשימה. מה אתה מעדיף?'
              : 'ערכת את הרשימה ידנית, והחלפה תבנה את הטקסט מחדש בלי השינויים שלך. מה אתה מעדיף?'}
          </p>
          <div className="flex flex-col gap-3">
            <Button
              variant="secondary"
              fullWidth
              className="py-2"
              onClick={() => setGuardFor(null)}
            >
              אני רוצה להישאר עם הטקסט שערכתי
            </Button>
            <Button
              variant="danger"
              fullWidth
              className="py-2"
              onClick={() => {
                updateScheduleCustomText(schedule.id, undefined)
                setGuardFor(null)
                if (guardFor === 'edit') doBack()
                else navigate(`/schedule/${schedule.id}/swap`)
              }}
            >
              {guardFor === 'edit'
                ? 'מעדיף למחוק את השינויים שלי ולערוך את הרשימה'
                : 'מעדיף למחוק את השינויים שלי ולהחליף'}
            </Button>
          </div>
        </Modal>
      )}

      <ShareBar text={displayedText} />
    </Screen>
  )
}
