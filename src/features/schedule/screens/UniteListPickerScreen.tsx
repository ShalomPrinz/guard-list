import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSchedules } from '../hooks/useSchedules'
import { formatDate } from '../../../shared/logic/formatting'
import Field from '../../../shared/ui/Field'
import ListRow, { List } from '../../../shared/ui/ListRow'
import PageHeader from '../../../shared/ui/PageHeader'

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
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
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
        <p className="py-6 text-center text-base text-fg-muted">לא נמצאו רשימות.</p>
      ) : (
        <List>
          {filtered.map((s) => (
            <ListRow
              key={s.id}
              title={s.name}
              subtitle={`${formatDate(s.date)} · ${s.stations.length} עמדות`}
              onClick={() => navigate(`/schedule/${scheduleId}/unite/${s.id}`)}
            />
          ))}
        </List>
      )}
    </div>
  )
}
