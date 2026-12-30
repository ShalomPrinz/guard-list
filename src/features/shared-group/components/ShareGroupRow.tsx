import { useState } from 'react'
import { ChevronLeft, Users } from 'lucide-react'
import type { Group } from '../../../shared/types'
import Button from '../../../shared/ui/Button'
import ListRow, { List } from '../../../shared/ui/ListRow'
import { useSharedGroup } from '../hooks/useSharedGroup'
import ShareGroupSheet from './ShareGroupSheet'

/** In the group's edit screen: opens the sharing sheet, and says who is in and whether changes get through. */
export default function ShareGroupRow({ group }: { group: Group }) {
  const { isShared, isOut, isStuck, others } = useSharedGroup(group.id)
  const [open, setOpen] = useState(false)

  function text(): [title: string, note?: string] {
    if (!isShared) return ['הקבוצה הזו משותפת', 'הטלפון הזה עוד לא מחובר אליה']
    if (isOut) return ['השיתוף נותק', 'שינויים כבר לא עוברים']
    const title = others.length > 0 ? `משותפת עם ${others.join(', ')}` : 'שיתוף הקבוצה'
    if (isStuck) return [title, 'אין חיבור. השינויים ממתינים בטלפון']
    return [title, others.length > 0 ? undefined : 'עוד אף אחד לא הצטרף']
  }
  const [title, note] = text()

  return (
    <div className="mb-4">
      {isShared || group.shared ? (
        <List>
          <ListRow
            icon={Users}
            title={title}
            subtitle={note}
            onClick={() => setOpen(true)}
            actions={<ChevronLeft aria-hidden className="me-2 h-5 w-5 text-fg-muted" />}
          />
        </List>
      ) : (
        <Button variant="ghost" fullWidth icon={Users} onClick={() => setOpen(true)}>
          שיתוף הקבוצה
        </Button>
      )}
      {open && <ShareGroupSheet group={group} onClose={() => setOpen(false)} />}
    </div>
  )
}
