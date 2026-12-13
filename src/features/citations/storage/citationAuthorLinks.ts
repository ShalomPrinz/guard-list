/**
 * Persists the mapping from citation author strings to member IDs.
 * A value of 'skip' means the user dismissed the prompt and never wants to be asked again.
 */

import { notifyStorageChange } from '../../../shared/store/store'

export const CITATION_AUTHOR_LINKS_KEY = 'citationAuthorLinks'

export function parseCitationAuthorLinks(raw: string | null): Record<string, string> {
  if (!raw) return {}
  try {
    return JSON.parse(raw) as Record<string, string>
  } catch {
    return {}
  }
}

export function getCitationAuthorLinks(
  storage: Storage = window.localStorage,
): Record<string, string> {
  return parseCitationAuthorLinks(storage.getItem(CITATION_AUTHOR_LINKS_KEY))
}

export function saveCitationAuthorLink(
  author: string,
  memberId: string,
  storage: Storage = window.localStorage,
): void {
  const links = getCitationAuthorLinks(storage)
  links[author] = memberId
  storage.setItem(CITATION_AUTHOR_LINKS_KEY, JSON.stringify(links))
  notifyStorageChange()
}

export function skipCitationAuthorLink(
  author: string,
  storage: Storage = window.localStorage,
): void {
  const links = getCitationAuthorLinks(storage)
  links[author] = 'skip'
  storage.setItem(CITATION_AUTHOR_LINKS_KEY, JSON.stringify(links))
  notifyStorageChange()
}

export function clearCitationAuthorLink(
  author: string,
  storage: Storage = window.localStorage,
): void {
  const links = getCitationAuthorLinks(storage)
  delete links[author]
  storage.setItem(CITATION_AUTHOR_LINKS_KEY, JSON.stringify(links))
  notifyStorageChange()
}
