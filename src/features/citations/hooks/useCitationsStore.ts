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

export function useCitations() {
  return useStoredValue(CITATIONS_KEY, parseCitations)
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
