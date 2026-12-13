import { ChevronRight, Users } from 'lucide-react'
import StepHeader from '../../../shared/ui/StepHeader'
import Card from '../../../shared/ui/Card'
import Button from '../../../shared/ui/Button'

interface Props {
  onBack: () => void
  total: number
}

export default function Step1NoGroups({ onBack, total }: Props) {
  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <StepHeader step={1} total={total} title="הגדרת עמדות" />
      <Card className="mb-4 flex flex-col items-center gap-3 py-8 text-center">
        <Users aria-hidden className="h-8 w-8 text-fg-muted" />
        <p className="text-base text-fg-muted">
          אין קבוצות שמורות. צור קבוצה לפני יצירת לוח שמירה.
        </p>
      </Card>
      <Button variant="secondary" size="lg" fullWidth icon={ChevronRight} onClick={onBack}>
        חזרה לדף הבית
      </Button>
    </div>
  )
}
