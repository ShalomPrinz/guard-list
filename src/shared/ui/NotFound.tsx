import { Home, SearchX } from 'lucide-react'
import Button from './Button'
import EmptyState from './EmptyState'
import Screen from './Screen'

interface Props {
  message: string
  onHome: () => void
}

/** A missing-item screen with the way home; named "לדף הבית" apart from the header's "חזרה לדף הבית". */
export default function NotFound({ message, onHome }: Props) {
  return (
    <Screen>
      <EmptyState icon={SearchX}>{message}</EmptyState>
      <Button variant="secondary" size="lg" fullWidth icon={Home} onClick={onHome}>
        לדף הבית
      </Button>
    </Screen>
  )
}
