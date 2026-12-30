import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useListGone } from '../hooks/useListGone'
import { useSchedule } from '../hooks/useSchedules'
import { uniteSchedules, formatUnifiedScheduleForWhatsApp } from '../logic/continueRound'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import ShareBar from '../../../shared/ui/ShareBar'
import WhatsAppPreview from '../../../shared/ui/WhatsAppPreview'
import Screen from '../../../shared/ui/Screen'

export default function UniteScreen() {
  const { scheduleId, targetScheduleId } = useParams<{
    scheduleId: string
    targetScheduleId: string
  }>()
  const navigate = useNavigate()
  const [isEditing, setIsEditing] = useState(false)
  const [editDraft, setEditDraft] = useState('')
  const [customText, setCustomText] = useState<string | undefined>(undefined)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const scheduleA = useSchedule(scheduleId)
  const scheduleB = useSchedule(targetScheduleId)
  useListGone(scheduleA !== undefined && scheduleB !== undefined)

  if (!scheduleA || !scheduleB) {
    return <NotFound message="לוח שמירה לא נמצא." onHome={() => navigate('/')} />
  }

  // Title and citation always come from the earlier schedule (lower createdAt)
  const earlier = scheduleA.createdAt <= scheduleB.createdAt ? scheduleA : scheduleB
  const later = scheduleA.createdAt <= scheduleB.createdAt ? scheduleB : scheduleA

  const unified = uniteSchedules(earlier, later)
  const whatsappText = formatUnifiedScheduleForWhatsApp(unified)
  const displayedText = customText ?? whatsappText

  return (
    <Screen>
      <PageHeader
        title={unified.name}
        subtitle="רשימה מאוחדת"
        onBack={() => navigate(`/schedule/${scheduleId}/result`)}
      />

      <WhatsAppPreview
        caption="תצוגה מקדימה - כך זה ייראה בוואצאפ"
        text={displayedText}
        isEditing={isEditing}
        editDraft={editDraft}
        onEditDraftChange={setEditDraft}
        isCustomized={customText !== undefined}
        onStartEdit={() => {
          setEditDraft(displayedText)
          setIsEditing(true)
        }}
        onConfirmEdit={() => {
          setCustomText(editDraft)
          setIsEditing(false)
        }}
        onCancelEdit={() => setIsEditing(false)}
        onRevert={() => setCustomText(undefined)}
      />

      <ShareBar text={displayedText} />
    </Screen>
  )
}
