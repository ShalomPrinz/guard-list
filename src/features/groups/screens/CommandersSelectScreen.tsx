import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { COMMANDER_RANKS, commanderRank, isCommander } from '../logic/roles'
import { useGroup } from '../hooks/useGroups'
import { updateMember } from '../storage/groups'
import type { CommanderRank, Member } from '../../../shared/types'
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
  const group = useGroup(groupId)
  // Commanders first, fixed on entry so a ticked row stays under the finger
  const [rowIds] = useState(() =>
    [...(group?.members ?? [])].sort((a, b) => rank(a) - rank(b)).map((m) => m.id),
  )

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  if (!group) {
    return <NotFound message="קבוצה לא נמצאה." onHome={() => navigate('/')} />
  }

  // `rank` null makes the member a warrior
  function setRank(memberId: string, rank: CommanderRank | null) {
    updateMember(group!.id, memberId, (m) => ({
      ...m,
      role: rank ? 'commander' : 'warrior',
      commanderRank: rank ?? undefined,
    }))
  }

  const count = group.members.filter(isCommander).length
  // Whoever was added meanwhile, by someone who shares the group, comes last
  const place = (m: Member) => (rowIds.includes(m.id) ? rowIds.indexOf(m.id) : rowIds.length)
  const rows = [...group.members].sort((a, b) => place(a) - place(b))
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
