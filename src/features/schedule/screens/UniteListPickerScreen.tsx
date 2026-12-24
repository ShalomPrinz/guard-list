import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSchedules } from '../hooks/useSchedules'
import { formatDate } from '../../../shared/logic/formatting'
import { SearchX } from 'lucide-react'
import EmptyState from '../../../shared/ui/EmptyState'
import Field from '../../../shared/ui/Field'
import ListRow, { List } from '../../../shared/ui/ListRow'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'

export default function UniteListPickerScreen() {
  const { scheduleId } = useParams<{ scheduleId: string }>()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  const allSchedules = useSchedules()
  const others = allSchedules
    .filter((s) => s.id !== scheduleId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const filtered = search.trim() ? others.filter((s) => s.name.includes(search.trim())) : others

  return (
    <Screen>
      <PageHeader title="בחר רשימה לאיחוד" onBack={() => navigate(-1)} />

      <Field
        label="חיפוש"
        hideLabel
        type="search"
        placeholder="חיפוש לפי שם סבב..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-4"
      />

      {filtered.length === 0 ? (
        <EmptyState icon={SearchX}>לא נמצאו רשימות.</EmptyState>
      ) : (
        <List>
          {filtered.map((s) => (
            <ListRow
              key={s.id}
              title={s.name}
              subtitle={[
                formatDate(s.date),
                s.stations[0]?.participants[0]?.startTime,
                `${s.stations.length} עמדות`,
              ]
                .filter(Boolean)
                .join(' · ')}
              onClick={() => navigate(`/schedule/${scheduleId}/unite/${s.id}`)}
            />
          ))}
        </List>
      )}
    </Screen>
  )
}
