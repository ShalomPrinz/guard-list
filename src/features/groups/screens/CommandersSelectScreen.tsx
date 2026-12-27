import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { COMMANDER_RANKS, commanderRank, isCommander } from '../logic/roles'
import { getGroupById, upsertGroup } from '../storage/groups'
import type { CommanderRank, Group, Member } from '../../../shared/types'
import { Check, Users } from 'lucide-react'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import EmptyState from '../../../shared/ui/EmptyState'
import { List } from '../../../shared/ui/ListRow'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import { cn } from '../../../shared/ui/cn'
import Screen from '../../../shared/ui/Screen'

const rank = (m: Member) => (isCommander(m) ? 0 : 1)

export default function CommandersSelectScreen() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()
  const [group, setGroup] = useState<Group | null>(null)
  // Commanders first, fixed on entry so a ticked row stays under the finger
  const [rowIds, setRowIds] = useState<string[]>([])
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
    setRowIds([...found.members].sort((a, b) => rank(a) - rank(b)).map((m) => m.id))
  }, [groupId])

  // `rank` null makes the member a warrior
  function setRank(memberId: string, rank: CommanderRank | null) {
    setGroup((prev) => {
      if (!prev) return prev
      const updated: Group = {
        ...prev,
        members: prev.members.map((m) =>
          m.id === memberId
            ? { ...m, role: rank ? 'commander' : 'warrior', commanderRank: rank ?? undefined }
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

  const count = group.members.filter(isCommander).length
  const rows = rowIds.flatMap((id) => group.members.find((m) => m.id === id) ?? [])
  const backToEdit = () => navigate(`/group/${group.id}/edit`)

  return (
    <Screen>
      <PageHeader
        title="בחר מפקדים"
        subtitle={
          count === 0 ? 'לא נבחרו מפקדים' : count === 1 ? 'נבחר מפקד אחד' : `נבחרו ${count} מפקדים`
        }
        onBack={backToEdit}
      />

      {rows.length === 0 ? (
        <EmptyState icon={Users}>אין חברים בקבוצה.</EmptyState>
      ) : (
        <List>
          {rows.map((member) => (
            <li key={member.id}>
              <label className="flex min-h-[56px] cursor-pointer items-center gap-3 px-4 py-2 transition-colors hover:bg-surface-muted/60">
                <input
                  type="checkbox"
                  checked={isCommander(member)}
                  onChange={() => setRank(member.id, isCommander(member) ? null : 'sergeant')}
                  className="h-5 w-5 shrink-0 rounded accent-accent"
                  aria-label={member.name}
                />
                <span className="min-w-0 flex-1 truncate text-base text-fg">{member.name}</span>
                <span
                  className={cn(
                    'text-sm',
                    isCommander(member) ? 'font-medium text-accent-text' : 'text-fg-muted',
                  )}
                >
                  {isCommander(member) ? 'מפקד' : 'לוחם'}
                </span>
              </label>
              {isCommander(member) && (
                <div className="animate-fadein px-4 pb-3">
                  <SegmentedControl<CommanderRank>
                    label={`התפקיד של ${member.name}`}
                    value={commanderRank(member)!}
                    onChange={(rank) => setRank(member.id, rank)}
                    options={COMMANDER_RANKS}
                  />
                </div>
              )}
            </li>
          ))}
        </List>
      )}

      <BottomBar>
        <Button size="lg" icon={Check} fullWidth onClick={backToEdit}>
          סיום
        </Button>
      </BottomBar>
    </Screen>
  )
}
