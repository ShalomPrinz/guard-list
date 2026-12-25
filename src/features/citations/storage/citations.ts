import type { Citation } from '../../../shared/types'
import { backupCitation, removeCitationBackup } from '../../../services/backup'
import { getLocalGroup, appendToDeleteLog } from './citationShare'
import { logCollectionDelete, markSharedCitationUsed } from './collection'
import { getUsername } from '../../../services/userStorage'
import { notifyStorageChange } from '../../../shared/store/store'

export const CITATIONS_KEY = 'citations'

export function parseCitations(raw: string | null): Citation[] {
  if (!raw) return []
  try {
    return JSON.parse(raw) as Citation[]
  } catch {
    return []
  }
}

export function getCitations(storage: Storage = window.localStorage): Citation[] {
  return parseCitations(storage.getItem(CITATIONS_KEY))
}

export function saveCitations(citations: Citation[], storage: Storage = window.localStorage): void {
  storage.setItem(CITATIONS_KEY, JSON.stringify(citations))
  notifyStorageChange()
}

export function upsertCitation(citation: Citation, storage: Storage = window.localStorage): void {
  const citations = getCitations(storage)
  const idx = citations.findIndex((c) => c.id === citation.id)
  if (idx >= 0) {
    citations[idx] = citation
  } else {
    citations.push(citation)
  }
  saveCitations(citations, storage)
  void backupCitation(citation)
}

export function deleteCitation(id: string, storage: Storage = window.localStorage): void {
  const citation = getCitations(storage).find((c) => c.id === id)
  if (citation?.createdByUsername && citation.createdByUsername !== getUsername()) {
    return
  }
  if (getLocalGroup(storage) !== null) {
    appendToDeleteLog(id, storage)
  }
  logCollectionDelete(id, storage)
  saveCitations(
    getCitations(storage).filter((c) => c.id !== id),
    storage,
  )
  void removeCitationBackup(id)
}

/** Deletes without logging, for applying a member's delete or dropping their citations; the own backup copy goes too. */
export function deleteCitationSilent(id: string, storage: Storage = window.localStorage): void {
  saveCitations(
    getCitations(storage).filter((c) => c.id !== id),
    storage,
  )
  void removeCitationBackup(id)
}

export function markCitationUsed(
  id: string,
  scheduleId: string,
  storage: Storage = window.localStorage,
): void {
  const citations = getCitations(storage)
  const idx = citations.findIndex((c) => c.id === id)
  if (idx < 0) return markSharedCitationUsed(id, scheduleId, storage)
  if (!citations[idx].usedInListIds.includes(scheduleId)) {
    citations[idx] = {
      ...citations[idx],
      usedInListIds: [...citations[idx].usedInListIds, scheduleId],
    }
    saveCitations(citations, storage)
    void backupCitation(citations[idx])
  }
}
