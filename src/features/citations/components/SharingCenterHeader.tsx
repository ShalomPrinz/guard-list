import { useNavigate } from 'react-router-dom'
import PageHeader from '../../../shared/ui/PageHeader'

export default function SharingCenterHeader() {
  const navigate = useNavigate()
  return <PageHeader title="מרכז השיתוף" onBack={() => navigate('/citations')} />
}
