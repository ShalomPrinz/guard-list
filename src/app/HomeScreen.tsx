import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteSchedule } from '../features/schedule/storage/schedules'
import { useShortListWizard } from '../features/short-list/ShortListWizardContext'
import { useGroups } from '../features/groups/hooks/useGroups'
import { useSchedules } from '../features/schedule/hooks/useSchedules'
import { useLeavingItems } from '../shared/hooks/useLeavingItems'
import { formatDate, formatTime } from '../shared/logic/formatting'
import type { Schedule } from '../shared/types'
import {
  ChartColumn,
  ClipboardList,
  Dices,
  Plus,
  Quote,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react'
import ConfirmDialog from '../shared/ui/ConfirmDialog'
import Button, { focusRing } from '../shared/ui/Button'
import IconButton from '../shared/ui/IconButton'
import ListRow, { List } from '../shared/ui/ListRow'
import type { RowEnter, RowExit } from '../shared/hooks/useRowMotion'
import Screen from '../shared/ui/Screen'
import BirthdayCard from '../features/groups/components/BirthdayCard'
import DeleteGroupDialog from '../features/shared-group/components/DeleteGroupDialog'
import ShareMark from '../features/shared-group/components/ShareMark'
import CreateGroupModal from '../features/groups/components/CreateGroupModal'

const INITIAL_DISPLAY = 5
const LOAD_MORE_COUNT = 10

export default function HomeScreen() {
  const navigate = useNavigate()
  const { clearSession: clearNameDraw } = useShortListWizard()
  const groups = useGroups()
  const groupRows = useLeavingItems(groups)
  const schedulesReversed = [...useSchedules()].reverse()
  const scheduleRows = useLeavingItems(schedulesReversed)
  const [latestReplaced, setLatestReplaced] = useState(false)
  const [deletedMsg, setDeletedMsg] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'group' | 'schedule'
    id: string
    name: string
  } | null>(null)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [visibleCount, setVisibleCount] = useState(INITIAL_DISPLAY)
  const [loadMoreClicked, setLoadMoreClicked] = useState(false)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const latestHeadingRef = useRef<HTMLHeadingElement>(null)
  const groupsHeadingRef = useRef<HTMLHeadingElement>(null)
  const earlierHeadingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  // The row that fills the freed place shows up while the deleted one leaves
  const [latest, ...earlier] = scheduleRows.shown.slice(0, visibleCount + scheduleRows.leavingCount)
  const latestLeaving = latest && scheduleRows.isLeaving(latest.id)

  // IntersectionObserver for infinite scroll
  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !loadMoreClicked) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && visibleCount < schedulesReversed.length) {
          setVisibleCount((prev) => Math.min(prev + LOAD_MORE_COUNT, schedulesReversed.length))
        }
      },
      { threshold: 0.1 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [schedulesReversed.length, visibleCount, loadMoreClicked])

  function handleLoadMore() {
    setVisibleCount((prev) => prev + LOAD_MORE_COUNT)
    setLoadMoreClicked(true)
  }

  /** The heading of the row's section keeps the focus, as the row and the dialog both go away. */
  function finishDelete(name: string, heading: HTMLElement | null) {
    setDeletedMsg(`"${name}" נמחק`)
    setConfirmDelete(null)
    heading?.focus({ preventScroll: true })
  }

  function finishDeleteGroup({ id, name }: { id: string; name: string }) {
    groupRows.startLeaving(id)
    finishDelete(name, groupsHeadingRef.current)
  }

  function handleDeleteSchedule(id: string, name: string) {
    scheduleRows.startLeaving(id)
    deleteSchedule(id)
    finishDelete(name, (id === latest?.id ? latestHeadingRef : earlierHeadingRef).current)
  }

  /** "היום 20:30", "אתמול 20:30" or the full date, so rounds with the same name tell apart. */
  function formatScheduleDate(isoDate: string) {
    const d = new Date(isoDate)
    const yesterday = new Date()
    yesterday.setDate(yesterday.getDate() - 1)
    const date = formatDate(d)
    const day =
      date === formatDate(new Date()) ? 'היום' : date === formatDate(yesterday) ? 'אתמול' : date
    return `${day} ${formatTime(d)}`
  }

  // Welcome state — shown when no groups exist yet
  if (groupRows.shown.length === 0) {
    return (
      <Screen key="welcome" className="items-center justify-center text-center">
        <img
          src="/app-icon.png"
          alt=""
          className="mb-5 h-20 w-20 rounded-2xl object-cover shadow-sm dark:brightness-0 dark:invert"
        />
        <h1 className="mb-2 text-2xl font-bold text-fg">רשימת שמירה</h1>
        <p className="mb-8 text-base text-fg-muted">ברוך הבא! כדי להתחיל, צור קבוצת לוחמים שמורה</p>
        <Button size="lg" icon={Plus} onClick={() => setShowCreateGroup(true)} className="px-10">
          צור קבוצה
        </Button>

        {showCreateGroup && (
          <CreateGroupModal
            onCreated={(group) => {
              setShowCreateGroup(false)
              navigate(`/group/${group.id}/edit`)
            }}
            onCancel={() => setShowCreateGroup(false)}
          />
        )}
      </Screen>
    )
  }

  const shortcuts: { label: string; icon: LucideIcon; onClick: () => void }[] = [
    {
      label: 'הגרלת שמות',
      icon: Dices,
      onClick: () => {
        if (groups.length === 0) return // the last one is on its way out
        clearNameDraw() // a draw left from an earlier list would overwrite it
        navigate(`/short-list/step1/${groups[0].id}`)
      },
    },
    { label: 'סטטיסטיקות', icon: ChartColumn, onClick: () => navigate('/statistics') },
    { label: 'ציטוטים', icon: Quote, onClick: () => navigate('/citations') },
  ]

  function renderLatest() {
    const replaced = latestLeaving && earlier.length > 0
    return renderScheduleRow(latest, {
      exit: latestLeaving ? (replaced ? 'swap' : 'delete') : undefined,
      enter: latestReplaced ? 'replace' : undefined,
      onExited: () => {
        setLatestReplaced(replaced)
        scheduleRows.finishLeaving(latest.id)
      },
    })
  }

  function renderEarlier(schedule: Schedule, index: number) {
    let exit: RowExit | undefined
    if (scheduleRows.isLeaving(schedule.id)) exit = 'delete'
    else if (latestLeaving && index === 0) exit = 'fold'
    let enter: RowEnter | undefined
    if (scheduleRows.leavingCount > 0) enter = latestLeaving ? 'open-with-fold' : 'open-with-delete'
    return renderScheduleRow(schedule, {
      exit,
      enter,
      // A folded row stays closed until it moves up into the latest list
      onExited: exit === 'delete' ? () => scheduleRows.finishLeaving(schedule.id) : undefined,
    })
  }

  function renderScheduleRow(
    schedule: Schedule,
    motion: { exit?: RowExit; enter?: RowEnter; onExited?: () => void },
  ) {
    return (
      <ListRow
        key={schedule.id}
        icon={ClipboardList}
        title={schedule.name || 'ללא שם'}
        subtitle={`${formatScheduleDate(schedule.createdAt)} · ${schedule.stations.length} עמדות`}
        onClick={() => navigate(`/schedule/${schedule.id}/result`)}
        {...motion}
        actions={
          <IconButton
            icon={Trash2}
            label="מחיקה"
            variant="danger"
            onClick={() =>
              setConfirmDelete({
                type: 'schedule',
                id: schedule.id,
                name: schedule.name || 'לוח שמירה זה',
              })
            }
          />
        }
      />
    )
  }

  return (
    <Screen>
      {/* Primary actions */}
      <div className="mb-8 flex flex-col gap-3">
        <Button
          size="lg"
          icon={Plus}
          fullWidth
          onClick={() => navigate('/schedule/new/step1')}
          className="min-h-14"
        >
          צור לוח שמירה
        </Button>
        <div className="grid grid-cols-3 gap-2">
          {shortcuts.map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-1 py-3 text-sm font-medium text-fg shadow-sm transition-[background-color,transform] duration-150 hover:bg-surface-muted active:scale-[0.98] active:bg-surface-muted ${focusRing}`}
            >
              <Icon aria-hidden className="h-6 w-6 text-accent" />
              {label}
            </button>
          ))}
        </div>
        <BirthdayCard groups={groups} />
      </div>

      {latest && (
        <section className="mb-8">
          <h2
            ref={latestHeadingRef}
            tabIndex={-1}
            className="mb-3 text-lg font-semibold text-fg outline-none"
          >
            לוח השמירה האחרון
          </h2>
          <List>{renderLatest()}</List>
        </section>
      )}

      {/* Saved Groups */}
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2
            ref={groupsHeadingRef}
            tabIndex={-1}
            className="text-lg font-semibold text-fg outline-none"
          >
            קבוצות שמורות
          </h2>
          <Button
            variant="ghost"
            icon={Plus}
            onClick={() => setShowCreateGroup(true)}
            className="-me-2 !text-accent-text"
          >
            קבוצה חדשה
          </Button>
        </div>

        <List>
          {groupRows.shown.map((group) => (
            <ListRow
              key={group.id}
              icon={Users}
              title={group.name}
              subtitle={
                <>
                  {group.members.length} חברים ·{' '}
                  {group.members.filter((m) => m.availability === 'base').length} בסיס
                  <ShareMark groupId={group.id} />
                </>
              }
              onClick={() => navigate(`/group/${group.id}/edit`)}
              exit={groupRows.isLeaving(group.id) ? 'delete' : undefined}
              onExited={() => groupRows.finishLeaving(group.id)}
              actions={
                <IconButton
                  icon={Trash2}
                  label="מחיקה"
                  variant="danger"
                  onClick={() =>
                    setConfirmDelete({ type: 'group', id: group.id, name: group.name })
                  }
                />
              }
            />
          ))}
        </List>
      </section>

      {/* Earlier schedules, last on the page because the list grows while scrolling */}
      {!latest && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-fg">לוחות שמירה קודמים</h2>
          <div className="animate-fadein flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line py-8 text-center">
            <ClipboardList aria-hidden className="h-6 w-6 text-fg-muted" />
            <p className="text-sm text-fg-muted">אין לוחות שמירה עדיין.</p>
          </div>
        </section>
      )}
      {earlier.length > 0 && (
        <section>
          <h2
            ref={earlierHeadingRef}
            tabIndex={-1}
            className="mb-3 text-lg font-semibold text-fg outline-none"
          >
            לוחות שמירה קודמים
          </h2>
          <List className="mb-4">{earlier.map(renderEarlier)}</List>
          {!loadMoreClicked && scheduleRows.shown.length > INITIAL_DISPLAY && (
            <Button variant="secondary" fullWidth onClick={handleLoadMore}>
              טען רשימות ישנות
            </Button>
          )}
          {loadMoreClicked && <div ref={sentinelRef} className="mt-4 h-1" />}
        </section>
      )}

      <p role="status" className="sr-only">
        {deletedMsg}
      </p>

      {/* Modals */}
      {showCreateGroup && (
        <CreateGroupModal
          onCreated={(group) => {
            setShowCreateGroup(false)
            navigate(`/group/${group.id}/edit`)
          }}
          onCancel={() => setShowCreateGroup(false)}
        />
      )}

      {confirmDelete?.type === 'group' && (
        <DeleteGroupDialog
          group={confirmDelete}
          onDeleted={() => finishDeleteGroup(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
      {confirmDelete?.type === 'schedule' && (
        <ConfirmDialog
          message={`למחוק את "${confirmDelete.name}"?`}
          onConfirm={() => handleDeleteSchedule(confirmDelete.id, confirmDelete.name)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </Screen>
  )
}
