import { useMemo } from 'react'
import { getUsername } from '../../../services/userStorage'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import { CITATIONS_KEY, parseCitations } from '../storage/citations'
import { CITATION_AUTHOR_LINKS_KEY, parseCitationAuthorLinks } from '../storage/citationAuthorLinks'
import {
  SHARE_GROUP_INVITATION_KEY,
  SHARE_GROUP_KEY,
  SHARE_OUTGOING_INVITATION_KEY,
  parseLocalGroup,
  parseLocalGroupInvitation,
  parseOutgoingInvitation,
} from '../storage/citationShare'
import {
  COLLECTION_CITATIONS_KEY,
  COLLECTION_KEY,
  parseCollection,
  parseCollectionCitations,
} from '../storage/collection'
import { withOthersCitations } from '../logic/collection'

export function useCitations() {
  return useStoredValue(CITATIONS_KEY, parseCitations)
}

/** The shared collection this phone is in, or null. */
export function useCollection() {
  return useStoredValue(COLLECTION_KEY, parseCollection)
}

export function useCollectionCitations() {
  return useStoredValue(COLLECTION_CITATIONS_KEY, parseCollectionCitations)
}

/** The user's own list and the others' shared citations, as getAllCitations(). */
export function useAllCitations() {
  const citations = useCitations()
  const shared = useCollectionCitations()
  const username = getUsername()
  return useMemo(
    () => withOthersCitations(citations, shared, username),
    [citations, shared, username],
  )
}

export function useCitationAuthorLinks() {
  return useStoredValue(CITATION_AUTHOR_LINKS_KEY, parseCitationAuthorLinks)
}

export function useLocalGroup() {
  return useStoredValue(SHARE_GROUP_KEY, parseLocalGroup)
}

export function useLocalGroupInvitation() {
  return useStoredValue(SHARE_GROUP_INVITATION_KEY, parseLocalGroupInvitation)
}

export function useOutgoingInvitation() {
  return useStoredValue(SHARE_OUTGOING_INVITATION_KEY, parseOutgoingInvitation)
}
