import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getGroupById, upsertGroup } from '../storage/groups'
import type { Group } from '../../../shared/types'
import { Check } from 'lucide-react'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import { cn } from '../../../shared/ui/cn'

export default function CommandersSelectScreen() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()
  const [group, setGroup] = useState<Group | null>(null)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    if (!groupId) {
      setNotFound(true)
      return
    }
    const found = getGroupById(groupId)
    if (!found) {
      setNotFound(true)
      return
    }
    setGroup(found)
  }, [groupId])

  function toggleRole(memberId: string) {
    setGroup((prev) => {
      if (!prev) return prev
      const updated = {
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? {
                ...m,
                role:
                  (m.role ?? 'warrior') === 'commander'
                    ? ('warrior' as const)
                    : ('commander' as const),
              }
            : m,
        ),
      }
      upsertGroup(updated)
      return updated
    })
  }

  if (notFound) {
    return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />
  }

  if (!group) return null

  const commanders = group.members.filter((m) => (m.role ?? 'warrior') === 'commander')
  const warriors = group.members.filter((m) => (m.role ?? 'warrior') === 'warrior')

  function renderMemberRow(memberId: string, memberName: string, isCommander: boolean) {
    return (
      <li key={memberId}>
        <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-surface-muted/60">
          <input
            type="checkbox"
            checked={isCommander}
            onChange={() => toggleRole(memberId)}
            className="h-5 w-5 shrink-0 rounded accent-accent"
            aria-label={memberName}
          />
          <span className="min-w-0 flex-1 truncate text-base text-fg">{memberName}</span>
          <span className={cn('text-sm', isCommander ? 'text-accent-text' : 'text-fg-muted')}>
            {isCommander ? 'מפקד' : 'לוחם'}
          </span>
        </label>
      </li>
    )
  }

  const sectionTitle = 'mb-2 text-sm font-semibold text-fg-muted'
  const emptyNote = 'rounded-2xl border border-dashed border-line px-4 py-3 text-sm text-fg-muted'
  const backToEdit = () => navigate(`/group/${group.id}/edit`)

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <PageHeader title="בחר מפקדים" onBack={backToEdit} />

      <section className="mb-4">
        <h3 className={sectionTitle}>מפקדים</h3>
        {commanders.length === 0 ? (
          <p className={emptyNote}>לא נבחרו מפקדים</p>
        ) : (
          <List>{commanders.map((m) => renderMemberRow(m.id, m.name, true))}</List>
        )}
      </section>

      <section className="mb-4">
        <h3 className={sectionTitle}>לוחמים</h3>
        {warriors.length === 0 ? (
          <p className={emptyNote}>אין לוחמים</p>
        ) : (
          <List>{warriors.map((m) => renderMemberRow(m.id, m.name, false))}</List>
        )}
      </section>

      <BottomBar>
        <Button size="lg" icon={Check} fullWidth onClick={backToEdit}>
          שמור וחזור
        </Button>
      </BottomBar>
    </div>
  )
}
