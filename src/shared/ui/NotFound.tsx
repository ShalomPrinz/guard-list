import { Home, SearchX } from 'lucide-react'
import Card from './Card'
import Button from './Button'

interface Props {
  message: string
  onHome: () => void
}

/** A missing-item screen with the way home; named "לדף הבית" apart from the header's "חזרה לדף הבית". */
export default function NotFound({ message, onHome }: Props) {
  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <Card className="mb-4 flex flex-col items-center gap-3 py-8 text-center">
        <SearchX aria-hidden className="h-8 w-8 text-fg-muted" />
        <p className="text-base text-fg-muted">{message}</p>
      </Card>
      <Button variant="secondary" size="lg" fullWidth icon={Home} onClick={onHome}>
        לדף הבית
      </Button>
    </div>
  )
}
