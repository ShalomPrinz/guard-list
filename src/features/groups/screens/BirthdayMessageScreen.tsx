import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'react-toastify'
import { Plus, RotateCcw } from 'lucide-react'
import type { Group, Member } from '../../../shared/types'
import MessageLineRow from '../components/MessageLineRow'
import { useBirthdayMessage } from '../hooks/useBirthdayMessage'
import { useGroup } from '../hooks/useGroups'
import { messageTitle } from '../logic/birthdayMessage'
import { memberPath } from '../logic/birthdays'
import { useLeavingItems } from '../../../shared/hooks/useLeavingItems'
import { useWhenGone } from '../../../shared/hooks/useWhenGone'
import Button from '../../../shared/ui/Button'
import { List } from '../../../shared/ui/ListRow'
import { prefersReducedMotion } from '../../../shared/ui/motion'
import NotFound from '../../../shared/ui/NotFound'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import ShareBar from '../../../shared/ui/ShareBar'

export default function BirthdayMessageScreen() {
  const { groupId, memberId } = useParams<{ groupId: string; memberId: string }>()
  const navigate = useNavigate()
  const openedInApp = useLocation().key !== 'default'
  const group = useGroup(groupId)
  const member = group?.members.find((m) => m.id === memberId)
  const lastName = useRef('')
  if (member) lastName.current = member.name

  // Removed by someone who shares the group
  useWhenGone(member !== undefined, () => {
    toast.info(`"${lastName.current}" כבר לא בקבוצה`)
    navigate(`/group/${groupId}/edit`, { replace: true })
  })

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  if (!group || !member) return <NotFound message="החבר לא נמצא." onHome={() => navigate('/')} />

  // Back to the home page, the calendar or the group, wherever it was opened from
  const back = () => (openedInApp ? navigate(-1) : navigate(memberPath(group.id, member.id)))
  return <Message group={group} member={member} onBack={back} />
}

interface Props {
  group: Group
  member: Member
  onBack: () => void
}

function Message({ group, member, onBack }: Props) {
  const message = useBirthdayMessage(group, member)
  const rows = useLeavingItems(message.lines)
  const addRef = useRef<HTMLDivElement>(null)

  function add() {
    flushSync(() => message.add?.())
    // The new sentence pushes the button down, maybe under the bar
    addRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    })
  }

  return (
    <Screen>
      <PageHeader title={messageTitle(member.name)} onBack={onBack} />

      {rows.shown.length > 0 && (
        <List>
          {rows.shown.map(({ id, text }) => (
            <MessageLineRow
              key={id}
              text={text}
              editing={message.editingId === id}
              leaving={rows.isLeaving(id)}
              onSwitch={() => message.switchLine(id)}
              onEdit={() => message.startEdit(id)}
              onChange={(own) => message.edit(id, own)}
              onDone={message.finishEdit}
              onRemove={() => {
                rows.startLeaving(id)
                message.remove(id)
              }}
              onExited={() => rows.finishLeaving(id)}
            />
          ))}
        </List>
      )}

      {message.add && (
        <div ref={addRef} className="mt-2 self-center">
          <Button variant="ghost" icon={Plus} onClick={add} className="!text-accent-text">
            עוד משפט
          </Button>
        </div>
      )}
      {message.changed && (
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={message.reset}
          className="self-center !text-fg-muted"
        >
          חזור לטקסט המקורי
        </Button>
      )}

      {message.text && <ShareBar text={message.text} />}
    </Screen>
  )
}
