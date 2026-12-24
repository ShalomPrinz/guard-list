import { useNavigate } from 'react-router-dom'
import PageHeader from '../../../shared/ui/PageHeader'
import Spinner from '../../../shared/ui/Spinner'

export default function SharingCenterHeader({ syncing }: { syncing: boolean }) {
  const navigate = useNavigate()
  return (
    <PageHeader
      title="מרכז השיתוף"
      onBack={() => navigate('/citations')}
      action={
        syncing && (
          <span role="status" className="flex items-center gap-2 text-sm text-fg-muted">
            <Spinner />
            מתעדכן...
          </span>
        )
      }
    />
  )
}
