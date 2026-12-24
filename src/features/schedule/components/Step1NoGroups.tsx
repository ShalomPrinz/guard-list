import { ChevronRight, Users } from 'lucide-react'
import StepHeader from '../../../shared/ui/StepHeader'
import Button from '../../../shared/ui/Button'
import EmptyState from '../../../shared/ui/EmptyState'
import Screen from '../../../shared/ui/Screen'

interface Props {
  onBack: () => void
  total: number
}

export default function Step1NoGroups({ onBack, total }: Props) {
  return (
    <Screen>
      <StepHeader step={1} total={total} title="הגדרת עמדות" />
      <EmptyState icon={Users}>אין קבוצות שמורות. צור קבוצה לפני יצירת לוח שמירה.</EmptyState>
      <Button variant="secondary" size="lg" fullWidth icon={ChevronRight} onClick={onBack}>
        לדף הבית
      </Button>
    </Screen>
  )
}
