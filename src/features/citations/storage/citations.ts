import type { Citation } from '../../../shared/types'
import { kvSet, kvDel } from '../../../services/cloudStorage'
import { getLocalGroup, appendToDeleteLog } from './citationShare'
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
  void kvSet('citations:' + citation.id, citation)
}

export function deleteCitation(id: string, storage: Storage = window.localStorage): void {
  const citation = getCitations(storage).find((c) => c.id === id)
  if (citation?.createdByUsername && citation.createdByUsername !== getUsername()) {
    return
  }
  if (getLocalGroup(storage) !== null) {
    appendToDeleteLog(id, storage)
  }
  saveCitations(
    getCitations(storage).filter((c) => c.id !== id),
    storage,
  )
  void kvDel('citations:' + id)
}

export function deleteCitationSilent(id: string, storage: Storage = window.localStorage): void {
  saveCitations(
    getCitations(storage).filter((c) => c.id !== id),
    storage,
  )
}

export function markCitationUsed(
  id: string,
  scheduleId: string,
  storage: Storage = window.localStorage,
): void {
  const citations = getCitations(storage)
  const idx = citations.findIndex((c) => c.id === id)
  if (idx >= 0 && !citations[idx].usedInListIds.includes(scheduleId)) {
    citations[idx] = {
      ...citations[idx],
      usedInListIds: [...citations[idx].usedInListIds, scheduleId],
    }
    saveCitations(citations, storage)
    void kvSet('citations:' + id, citations[idx])
  }
}
