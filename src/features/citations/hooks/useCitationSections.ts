import { useState, useEffect, useRef } from 'react'
import {
  SECTION_INITIAL,
  buildCitationSections,
  getSectionItems as getFilteredSectionItems,
  loadMoreCount,
  scrollMoreCount,
} from '../logic/citationSections'
import type { Citation } from '../../../shared/types'

/** Sections by creator, each paged by "load more" and then by an IntersectionObserver sentinel. */
export default function useCitationSections(
  citations: Citation[],
  currentUsername: string | null,
  search: string,
) {
  const [sectionVisible, setSectionVisible] = useState<Record<string, number>>({})
  const [sectionLoadMoreClicked, setSectionLoadMoreClicked] = useState<Record<string, boolean>>({})
  const sentinelRefs = useRef<Map<string, HTMLDivElement | null>>(new Map())

  // Reset section visible counts when search changes
  useEffect(() => {
    setSectionVisible({})
    setSectionLoadMoreClicked({})
  }, [search])

  function getSectionItems(key: string): Citation[] {
    return getFilteredSectionItems(citations, key, currentUsername, search)
  }

  function getSectionVisible(key: string): number {
    return sectionVisible[key] ?? SECTION_INITIAL
  }

  // IntersectionObserver per section
  useEffect(() => {
    const observers: IntersectionObserver[] = []
    sentinelRefs.current.forEach((el, key) => {
      if (!el || !sectionLoadMoreClicked[key]) return
      const sectionItems = getSectionItems(key)
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting && getSectionVisible(key) < sectionItems.length) {
            setSectionVisible((prev) => ({
              ...prev,
              [key]: scrollMoreCount(prev[key], sectionItems.length),
            }))
          }
        },
        { threshold: 0.1 },
      )
      observer.observe(el)
      observers.push(observer)
    })
    return () => observers.forEach((o) => o.disconnect())
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: sentinelRefs is a stable ref container; its .current mutations must not re-trigger the IntersectionObserver setup
  }, [sectionVisible, sectionLoadMoreClicked, citations.length, search])

  function loadMore(key: string) {
    setSectionVisible((prev) => ({ ...prev, [key]: loadMoreCount(prev[key]) }))
    setSectionLoadMoreClicked((prev) => ({ ...prev, [key]: true }))
  }

  function registerSentinel(key: string, el: HTMLDivElement | null) {
    sentinelRefs.current.set(key, el)
  }

  return {
    sections: buildCitationSections(citations, currentUsername, search),
    getSectionVisible,
    loadMore,
    registerSentinel,
  }
}
