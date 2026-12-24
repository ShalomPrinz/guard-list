import { useParams, useNavigate } from 'react-router-dom'
import { useStatistics } from '../hooks/useStatistics'
import { formatDate } from '../../../shared/logic/formatting'
import { History } from 'lucide-react'
import EmptyState from '../../../shared/ui/EmptyState'
import { List } from '../../../shared/ui/ListRow'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} דק׳`
  if (m === 0) return `${h} ש׳`
  return `${h} ש׳ ${m} דק׳`
}

export default function ParticipantHistoryScreen() {
  const { participantName } = useParams<{ participantName: string }>()
  const navigate = useNavigate()

  const name = participantName ? decodeURIComponent(participantName) : ''
  const stats = useStatistics()
  const participant = name ? stats.participants[name] : undefined

  const history = participant
    ? [...participant.history].sort((a, b) => {
        // Sort by date desc, then startTime desc
        if (b.date !== a.date) return b.date.localeCompare(a.date)
        return b.startTime.localeCompare(a.startTime)
      })
    : []

  return (
    <Screen>
      <PageHeader
        title={name}
        subtitle={
          participant &&
          `${participant.totalShifts} משמרות · ${formatDuration(participant.totalMinutes)}`
        }
        onBack={() => navigate('/statistics')}
      />

      {!participant || history.length === 0 ? (
        <EmptyState icon={History}>אין היסטוריה למשתתף זה.</EmptyState>
      ) : (
        <List>
          {history.map((record, i) => (
            <li key={i} className="px-4 py-3">
              <div className="mb-1 flex items-center justify-between gap-3 text-sm text-fg-muted">
                <span className="font-medium">{formatDate(record.date)}</span>
                <span className="truncate">{record.stationName}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base font-medium tabular-nums text-fg">
                  {record.startTime} – {record.endTime}
                </span>
                <span className="text-sm text-fg-muted">
                  {formatDuration(record.durationMinutes)}
                </span>
              </div>
              <p className="mt-0.5 truncate text-sm text-fg-muted">{record.scheduleName}</p>
            </li>
          ))}
        </List>
      )}
    </Screen>
  )
}
