import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { toast } from 'react-toastify'
import { Plus, Quote, Search, Users } from 'lucide-react'
import { getUsername } from '../../../services/userStorage'
import BottomBar from '../../../shared/ui/BottomBar'
import Button from '../../../shared/ui/Button'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import EmptyState from '../../../shared/ui/EmptyState'
import { inputClass } from '../../../shared/ui/Field'
import PageHeader from '../../../shared/ui/PageHeader'
import Screen from '../../../shared/ui/Screen'
import SegmentedControl from '../../../shared/ui/SegmentedControl'
import { cn } from '../../../shared/ui/cn'
import type { Citation, Member } from '../../../shared/types'
import { useGroups } from '../../groups/hooks/useGroups'
import CitationEditModal from '../components/CitationEditModal'
import CitationList from '../components/CitationList'
import GuestInboxModal from '../components/GuestInboxModal'
import GuestInboxRow from '../components/GuestInboxRow'
import ServerUnreachableNotice from '../../../shared/ui/ServerUnreachableNotice'
import SharedCollectionStatus from '../components/SharedCollectionStatus'
import ShareSheet from '../components/ShareSheet'
import { useCitationEditor } from '../hooks/useCitationEditor'
import { useAllCitations } from '../hooks/useCitationsStore'
import { useGuestInbox } from '../hooks/useGuestInbox'
import { useRetry } from '../../../shared/hooks/useRetry'
import { useSharedCollection } from '../hooks/useSharedCollection'
import { isMine, isShareable } from '../logic/collection'
import { SERVER_UNREACHABLE_MESSAGE } from '../logic/sharing'

type Tab = 'mine' | 'shared'

const tabs = [
  { value: 'mine' as const, label: 'שלי' },
  { value: 'shared' as const, label: 'משותף' },
]

/** What other screens pass along: Step 4 picks a citation here, and a join lands on the shared tab. */
export interface CitationsLocationState {
  selectionMode?: boolean
  tab?: Tab
}

export default function CitationsScreen() {
  const navigate = useNavigate()
  const state = useLocation().state as CitationsLocationState | null
  const selectionMode = state?.selectionMode ?? false
  const currentUsername = getUsername()

  const [tab, setTab] = useState<Tab>(state?.tab ?? 'mine')
  const [search, setSearch] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(false)

  const allMembers: Member[] = useGroups().flatMap((g) => g.members)
  const editor = useCitationEditor(allMembers)
  const shared = useSharedCollection()
  const inbox = useGuestInbox(currentUsername ?? '', !selectionMode)
  const inboxRetry = useRetry(inbox.refresh)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    void shared.sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening: the others' news
  }, [])

  const all = useAllCitations()
  const inCollection = shared.collection !== null
  const isSharing = inCollection || shared.awaitingMove
  const own = all.filter((c) => isMine(c, currentUsername))
  // Copies an old group left behind still show after it is gone.
  const sharedList = all.filter((c) =>
    isMine(c, currentUsername) ? isSharing && isShareable(c) : true,
  )
  const shown = tab === 'mine' ? own : sharedList
  const offerSharing = tab === 'shared' && !isSharing

  async function handleCreate() {
    if ((await shared.create()) === 'unreachable') {
      toast.error(SERVER_UNREACHABLE_MESSAGE)
      return
    }
    setTab('shared')
    setShareOpen(true)
  }

  function handleSelect(citation: Citation) {
    navigate('/schedule/new/step4', { state: { selectedCitation: citation } })
  }

  function emptyText(): string | null {
    if (tab === 'mine') return 'אין ציטוטים עדיין.'
    if (offerSharing) {
      return selectionMode
        ? 'אין לך אוסף משותף. אפשר להתחיל אחד מעמוד הציטוטים.'
        : 'באוסף משותף כל החברים רואים את הציטוטים של כולם. כדי להצטרף לאוסף של חבר, בקש ממנו קישור.'
    }
    // Before the first answer there may be citations this phone doesn't have yet.
    return shared.collection?.syncedAt ? 'האוסף עדיין ריק. מה שתוסיף יופיע אצל כולם.' : null
  }

  // The shared tab says by itself that there is no answer, its retry included.
  const sharedTabSaysIt = tab === 'shared' && ['unreachable', 'syncing'].includes(shared.syncStatus)
  const empty = shown.length === 0 ? emptyText() : null

  return (
    <Screen>
      <PageHeader
        title={selectionMode ? 'בחר ציטוט' : 'ציטוטים'}
        onBack={() => navigate(selectionMode ? '/schedule/new/step4' : '/')}
        action={
          !selectionMode && (
            <Button
              variant="ghost"
              icon={Users}
              onClick={() => setShareOpen(true)}
              className="-me-2 !text-accent-text"
            >
              שיתוף
            </Button>
          )
        }
      />

      {inbox.waiting.length > 0 && (
        <GuestInboxRow count={inbox.waiting.length} onOpen={() => setInboxOpen(true)} />
      )}
      {inbox.failed && !sharedTabSaysIt && (
        <ServerUnreachableNotice retrying={inboxRetry.retrying} onRetry={inboxRetry.retry}>
          אין כרגע חיבור לשרת, ולכן ציטוטים שאורחים שלחו לא יופיעו.
        </ServerUnreachableNotice>
      )}

      <div className="mb-4">
        <SegmentedControl label="אוסף" options={tabs} value={tab} onChange={setTab} />
      </div>

      {!(offerSharing && shown.length === 0) && (
        <div className="relative mb-4">
          <Search
            aria-hidden
            className="pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted"
          />
          <input
            type="search"
            aria-label="חיפוש ציטוטים"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="חיפוש לפי טקסט או מחבר..."
            className={cn(inputClass, 'pr-10')}
          />
        </div>
      )}

      {tab === 'shared' && isSharing && <SharedCollectionStatus shared={shared} />}

      {empty ? (
        <EmptyState icon={tab === 'mine' ? Quote : Users}>{empty}</EmptyState>
      ) : (
        <CitationList
          key={tab}
          citations={shown}
          search={search}
          currentUsername={currentUsername}
          sharing={inCollection}
          selectionMode={selectionMode}
          allMembers={allMembers}
          onSelect={handleSelect}
          onEdit={editor.openEdit}
        />
      )}

      {!selectionMode && (
        <BottomBar>
          {offerSharing ? (
            <Button
              size="lg"
              icon={Users}
              fullWidth
              loading={shared.loadingAction === 'create'}
              onClick={() => void handleCreate()}
            >
              התחל אוסף משותף
            </Button>
          ) : (
            <Button size="lg" icon={Plus} fullWidth onClick={editor.openNew}>
              הוסף ציטוט
            </Button>
          )}
        </BottomBar>
      )}

      {shareOpen && (
        <ShareSheet
          shared={shared}
          currentUser={currentUsername ?? ''}
          onCreate={() => void handleCreate()}
          onLeft={() => {
            setShareOpen(false)
            setTab('mine')
          }}
          onClose={() => setShareOpen(false)}
        />
      )}

      {inboxOpen && inbox.waiting.length > 0 && (
        <GuestInboxModal
          inbox={inbox}
          allMembers={allMembers}
          onClose={() => setInboxOpen(false)}
        />
      )}

      {editor.editing !== null && (
        <CitationEditModal
          editing={editor.editing}
          allMembers={allMembers}
          onChange={editor.change}
          onWarriorChange={editor.chooseWarrior}
          onAuthorBlur={editor.formatAuthor}
          onDelete={() => setConfirmDeleteId(editor.editing!.id)}
          onClose={editor.close}
          onSave={editor.save}
        />
      )}

      {confirmDeleteId && (
        <ConfirmDialog
          message="למחוק את הציטוט?"
          onConfirm={() => {
            editor.remove(confirmDeleteId)
            setConfirmDeleteId(null)
          }}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </Screen>
  )
}
