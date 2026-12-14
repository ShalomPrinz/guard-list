import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { resetStatistics } from '../storage/statistics'
import { useStatistics } from '../hooks/useStatistics'
import { useCitationAuthorLinks, useCitations } from '../../citations/hooks/useCitationsStore'
import { useGroups } from '../../groups/hooks/useGroups'
import { formatAuthorName } from '../../citations/logic/citations'
import { History, RotateCcw } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import IconButton from '../../../shared/ui/IconButton'
import PageHeader from '../../../shared/ui/PageHeader'
import SegmentedControl from '../../../shared/ui/SegmentedControl'

type Tab = 'guard-time' | 'citations'

const tabs = [
  { value: 'guard-time' as const, label: 'זמני שמירה' },
  { value: 'citations' as const, label: 'ציטוטים' },
]

const tableHead =
  'grid items-center gap-x-3 border-b border-line px-4 py-2.5 text-sm font-medium text-fg-muted'
const tableRow = 'grid min-h-[56px] items-center gap-x-3 px-4 py-1.5 text-base'
const numCell = 'text-center tabular-nums text-fg-muted'
const emptyNote =
  'rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-fg-muted'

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

  // ── Citations tab data ─────────────────────────────────────────────────────

  const allCitations = useCitations()
  const authorLinks = useCitationAuthorLinks()
  const allMembers = useGroups().flatMap((g) => g.members)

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

  function handleReset() {
    resetStatistics()
    setConfirmReset(false)
  }

  return (
    <div className="animate-fadein mx-auto max-w-lg px-4 py-6">
      <PageHeader title="סטטיסטיקות" onBack={() => navigate('/')} />

      <div className="mb-4">
        <SegmentedControl label="תצוגה" options={tabs} value={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'guard-time' && (
        <>
          {guardRows.length === 0 ? (
            <p className={`${emptyNote} mb-6`}>
              אין נתונים עדיין. צור לוח שמירה כדי לצבור סטטיסטיקות.
            </p>
          ) : (
            <Card className="mb-6 overflow-hidden p-0">
              <div className={`${tableHead} grid-cols-[1fr_2.5rem_4rem_2.75rem]`}>
                <span>שם</span>
                <span className="text-center">משמרות</span>
                <span className="text-center">זמן</span>
                <span />
              </div>
              <ul className="divide-y divide-line">
                {guardRows.map((row) => (
                  <li key={row.name} className={`${tableRow} grid-cols-[1fr_2.5rem_4rem_2.75rem]`}>
                    <span className="truncate font-medium text-fg">{row.name}</span>
                    <span className={numCell}>{row.totalShifts}</span>
                    <span className={numCell}>{formatDuration(row.totalMinutes)}</span>
                    <IconButton
                      icon={History}
                      label="היסטוריה"
                      onClick={() => navigate(`/statistics/${encodeURIComponent(row.name)}`)}
                    />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Button
            variant="danger-soft"
            icon={RotateCcw}
            fullWidth
            onClick={() => setConfirmReset(true)}
          >
            איפוס כל הסטטיסטיקות
          </Button>
        </>
      )}

      {activeTab === 'citations' && (
        <>
          {citationRows.length === 0 ? (
            <p className={emptyNote}>
              אין ציטוטים משויכים עדיין. לאחר שימוש בציטוט מהאוסף, תישאל לשייך אותו ללוחם — ואז
              הנתונים יופיעו כאן.
            </p>
          ) : (
            <Card className="overflow-hidden p-0">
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
          message="למחוק את כל הסטטיסטיקות?"
          confirmLabel="איפוס"
          onConfirm={handleReset}
          onCancel={() => setConfirmReset(false)}
        />
      )}
    </div>
  )
}
