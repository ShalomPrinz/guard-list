import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { resetStatistics } from '../storage/statistics'
import { useStatistics } from '../hooks/useStatistics'
import { useAllCitations, useCitationAuthorLinks } from '../../citations/hooks/useCitationsStore'
import { useGroups } from '../../groups/hooks/useGroups'
import { formatAuthorName } from '../../citations/logic/citations'
import { ChartColumn, History, Quote, RotateCcw } from 'lucide-react'
import { parseShares, SHARES_KEY } from '../../shared-group/storage/shares'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import EmptyState from '../../../shared/ui/EmptyState'
import PageHeader from '../../../shared/ui/PageHeader'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import Screen from '../../../shared/ui/Screen'

type Tab = 'guard-time' | 'citations'

const tabs = [
  { value: 'guard-time' as const, label: 'זמני שמירה' },
  { value: 'citations' as const, label: 'ציטוטים' },
]

const tableHead =
  'grid items-center gap-x-3 border-b border-line px-4 py-2.5 text-sm font-medium text-fg-muted'
const tableRow = 'grid min-h-[56px] items-center gap-x-3 px-4 py-1.5 text-base'
const guardCols = 'grid-cols-[1fr_5rem_3.5rem_1.5rem]'
const numCell = 'text-center tabular-nums text-fg-muted'

function formatDuration(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  if (h === 0) return `${m}′`
  if (m === 0) return `${h}ש׳`
  return `${h}ש׳ ${m}′`
}

export default function StatisticsScreen() {
  const navigate = useNavigate()
  const stats = useStatistics()
  const [confirmReset, setConfirmReset] = useState(false)
  const [activeTab, setActiveTab] = useState<Tab>('guard-time')

  // ── Guard-time tab data ────────────────────────────────────────────────────

  const guardRows = Object.entries(stats.participants)
    .map(([name, p]) => ({ name, totalShifts: p.totalShifts, totalMinutes: p.totalMinutes }))
    .sort((a, b) => b.totalMinutes - a.totalMinutes)
  // At least 1, so an all-zero table draws empty bars
  const maxMinutes = Math.max(1, guardRows[0]?.totalMinutes ?? 0)

  // ── Citations tab data ─────────────────────────────────────────────────────

  const allCitations = useAllCitations()
  const authorLinks = useCitationAuthorLinks()
  const groups = useGroups()
  const allMembers = groups.flatMap((g) => g.members)

  // Build per-member citation counts using links first, name-match fallback
  const memberCitationMap = new Map<string, { name: string; inDB: number; used: number }>()

  for (const citation of allCitations) {
    let memberId: string | undefined
    const linked = authorLinks[citation.author]

    if (linked && linked !== 'skip') {
      memberId = linked
    } else if (!linked) {
      // Fallback: format warrior names and compare
      const match = allMembers.find((m) => formatAuthorName(m.name) === citation.author)
      if (match) memberId = match.id
    }

    if (!memberId) continue
    const member = allMembers.find((m) => m.id === memberId)
    if (!member) continue

    const entry = memberCitationMap.get(memberId) ?? { name: member.name, inDB: 0, used: 0 }
    entry.inDB++
    if (citation.usedInListIds.length > 0) entry.used++
    memberCitationMap.set(memberId, entry)
  }

  const citationRows = Array.from(memberCitationMap.values()).sort((a, b) => b.inDB - a.inDB)

  // Their hours are one count for everyone in them, so the reset is too
  const shares = useStoredValue(SHARES_KEY, parseShares)
  const sharedNames = groups
    .filter(({ id }) => shares[id] && !shares[id].out && shares[id].people.length > 1)
    .map((g) => `"${g.name}"`)

  function handleReset() {
    resetStatistics()
    setConfirmReset(false)
  }

  return (
    <Screen>
      <PageHeader title="סטטיסטיקות" onBack={() => navigate('/')} />

      <div className="mb-4">
        <SegmentedControl label="תצוגה" options={tabs} value={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'guard-time' &&
        (guardRows.length === 0 ? (
          <EmptyState icon={ChartColumn}>
            אין נתונים עדיין. צור לוח שמירה כדי לצבור סטטיסטיקות.
          </EmptyState>
        ) : (
          <>
            <Card className="mb-6 overflow-hidden !p-0">
              <div className={`${tableHead} ${guardCols}`}>
                <span>שם</span>
                <span>זמן</span>
                <span className="text-center">משמרות</span>
                <span />
              </div>
              <ul className="divide-y divide-line">
                {guardRows.map((row) => (
                  <li key={row.name} className={`${tableRow} ${guardCols} relative`}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-fg">{row.name}</span>
                      <span
                        aria-hidden
                        className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-muted"
                      >
                        <span
                          className="block h-full rounded-full bg-accent"
                          style={{ width: `${(row.totalMinutes / maxMinutes) * 100}%` }}
                        />
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-medium tabular-nums text-fg">
                      {formatDuration(row.totalMinutes)}
                    </span>
                    <span className={numCell}>{row.totalShifts}</span>
                    {/* Its ::after covers the row, so a tap anywhere opens the history. */}
                    <button
                      type="button"
                      aria-label="היסטוריה"
                      title="היסטוריה"
                      onClick={() => navigate(`/statistics/${encodeURIComponent(row.name)}`)}
                      className="flex h-11 items-center justify-end text-fg-muted after:absolute after:inset-0 after:transition-colors after:duration-150 hover:after:bg-fg/[0.03] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent active:after:bg-fg/[0.06]"
                    >
                      <History aria-hidden className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
            <Button
              variant="ghost"
              icon={RotateCcw}
              fullWidth
              onClick={() => setConfirmReset(true)}
              className="!text-danger-text"
            >
              איפוס כל הסטטיסטיקות
            </Button>
          </>
        ))}

      {activeTab === 'citations' && (
        <>
          {citationRows.length === 0 ? (
            <EmptyState icon={Quote}>
              אין ציטוטים משויכים עדיין. לאחר שימוש בציטוט מהאוסף, תישאל לשייך אותו ללוחם — ואז
              הנתונים יופיעו כאן.
            </EmptyState>
          ) : (
            <Card className="overflow-hidden !p-0">
              <div className={`${tableHead} grid-cols-[1fr_3.5rem_3.5rem]`}>
                <span>לוחם</span>
                <span className="text-center">באוסף</span>
                <span className="text-center">בשימוש</span>
              </div>
              <ul className="divide-y divide-line">
                {citationRows.map((row) => (
                  <li key={row.name} className={`${tableRow} grid-cols-[1fr_3.5rem_3.5rem]`}>
                    <span className="truncate font-medium text-fg">{row.name}</span>
                    <span className={numCell}>{row.inDB}</span>
                    <span className={numCell}>{row.used}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}

      {confirmReset && (
        <ConfirmDialog
          message={
            sharedNames.length === 0
              ? 'למחוק את כל הסטטיסטיקות?'
              : `למחוק את כל הסטטיסטיקות? השעות של ${sharedNames.join(', ')} יימחקו גם אצל כל מי שאיתך בקבוצה.`
          }
          confirmLabel="איפוס"
          onConfirm={handleReset}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </Screen>
  )
}
