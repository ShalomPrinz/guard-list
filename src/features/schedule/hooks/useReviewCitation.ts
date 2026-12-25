import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { getAllCitations } from '../../citations/storage/collection'
import { getCitationAuthorLinks } from '../../citations/storage/citationAuthorLinks'
import {
  autoAuthorOf,
  fillAuthorFromWarrior,
  pickRandomCitation,
} from '../../citations/logic/citations'
import type { Citation, Member, WizardSession } from '../../../shared/types'
import type { CitationMode } from '../logic/review'

function linkedMemberId(author: string | undefined): string {
  if (!author) return ''
  const link = getCitationAuthorLinks()[author]
  return link && link !== 'skip' ? link : ''
}

/** Step 4's quote choice: mode, picked citation, manual quote fields and the warrior links. */
export function useReviewCitation(session: WizardSession | null, groupMembers: Member[]) {
  const navigate = useNavigate()
  const location = useLocation()

  // Applies a citation picked on CitationsScreen, then clears the navigation state.
  useEffect(() => {
    const state = location.state as {
      selectedCitation?: Citation
    } | null
    let shouldClearState = false
    if (state?.selectedCitation) {
      setCitationModeState('collection')
      setSelectedCitation(state.selectedCitation)
      shouldClearState = true
    }
    if (shouldClearState) {
      navigate(location.pathname, { replace: true, state: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: effect must run only on mount to clear navigation state; adding navigate/location.state would cause a navigation loop
  }, [])

  const [quote, setQuote] = useState(session?.quote ?? '')
  const [quoteAuthor, setQuoteAuthor] = useState(session?.quoteAuthor ?? '')
  const [citationMode, setCitationModeState] = useState<CitationMode>(
    session?.citationMode ?? 'manual',
  )
  const [selectedCitation, setSelectedCitation] = useState<Citation | null>(() => {
    if (!session?.citationId) return null
    return getAllCitations().find((c) => c.id === session.citationId) ?? null
  })
  // Warrior linked to the current DB citation (random or collection mode)
  const [citationLinkedMemberId, setCitationLinkedMemberId] = useState<string>(() => {
    if (!session?.citationId) return ''
    return linkedMemberId(getAllCitations().find((c) => c.id === session.citationId)?.author)
  })
  const [saveToCollection, setSaveToCollection] = useState(session?.saveToCollection ?? true)
  const [autoFormatAuthor, setAutoFormatAuthor] = useState(session?.autoFormatAuthor ?? true)
  const [manualLinkedMemberId, setManualLinkedMemberId] = useState(
    () => session?.quoteMemberId ?? linkedMemberId(session?.quoteAuthor),
  )
  // The manual author as filled from the warrior ('' = typed by hand)
  const [autoQuoteAuthor, setAutoQuoteAuthor] = useState(() =>
    autoAuthorOf(quoteAuthor, memberName(manualLinkedMemberId)),
  )

  function memberName(memberId: string): string | undefined {
    return groupMembers.find((m) => m.id === memberId)?.name
  }

  function chooseManualWarrior(memberId: string) {
    const filled = fillAuthorFromWarrior(quoteAuthor, autoQuoteAuthor, memberName(memberId))
    setManualLinkedMemberId(memberId)
    setQuoteAuthor(filled.author)
    setAutoQuoteAuthor(filled.autoAuthor)
  }

  function setCitationMode(mode: CitationMode) {
    setCitationModeState(mode)
    if (mode === 'random') {
      setSelectedCitation(pickRandomCitation(getAllCitations()) ?? null)
    } else if (mode === 'collection') {
      setSelectedCitation(null)
    }
  }

  function rerollCitation() {
    setSelectedCitation(pickRandomCitation(getAllCitations()) ?? null)
  }

  // Sync the warrior-link dropdown when the selected citation changes (reroll / collection pick)
  useEffect(() => {
    setCitationLinkedMemberId(linkedMemberId(selectedCitation?.author))
  }, [selectedCitation])

  // The quote choice as a session patch, so Back to Step 3 and Next again restores it.
  function sessionDraft(): Partial<WizardSession> {
    return {
      quote,
      quoteAuthor,
      quoteMemberId: manualLinkedMemberId,
      citationMode,
      citationId: selectedCitation?.id,
      saveToCollection,
      autoFormatAuthor,
    }
  }

  return {
    sessionDraft,
    citationMode,
    setCitationMode,
    selectedCitation,
    rerollCitation,
    quote,
    setQuote,
    quoteAuthor,
    setQuoteAuthor,
    citationLinkedMemberId,
    setCitationLinkedMemberId,
    saveToCollection,
    setSaveToCollection,
    autoFormatAuthor,
    setAutoFormatAuthor,
    manualLinkedMemberId,
    chooseManualWarrior,
  }
}

export type ReviewCitation = ReturnType<typeof useReviewCitation>
