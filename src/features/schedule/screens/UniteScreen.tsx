import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Quote } from 'lucide-react'
import { useSchedule } from '../hooks/useSchedules'
import { uniteSchedules, formatUnifiedScheduleForWhatsApp } from '../logic/continueRound'
import Card from '../../../shared/ui/Card'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import ShareBar from '../../../shared/ui/ShareBar'
import WhatsAppPreview from '../../../shared/ui/WhatsAppPreview'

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
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <PageHeader
        title={unified.name}
        subtitle="רשימה מאוחדת"
        onBack={() => navigate(`/schedule/${scheduleId}/result`)}
      />

      <WhatsAppPreview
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

      {unified.quote && (
        <Card className="mb-6 flex gap-3">
          <Quote aria-hidden className="h-5 w-5 shrink-0 text-accent" />
          <div>
            <p className="text-base italic text-fg">"{unified.quote}"</p>
            {unified.quoteAuthor && (
              <p className="mt-1 text-sm text-fg-muted">— {unified.quoteAuthor}</p>
            )}
          </div>
        </Card>
      )}

      <ShareBar text={displayedText} />
    </div>
  )
}
