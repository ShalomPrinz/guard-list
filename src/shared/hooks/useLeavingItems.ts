import { useState } from 'react'

/** A list as the screen shows it: a deleted item, already gone from `items`, keeps its place until its row has left. */
export function useLeavingItems<T extends { id: string }>(items: T[]) {
  const [leaving, setLeaving] = useState<{ item: T; index: number }[]>([])

  // Last deleted goes back first, so each index still points at the list it was taken from
  const shown = leaving.reduceRight(
    (list, { item, index }) =>
      list.some((i) => i.id === item.id)
        ? list
        : [...list.slice(0, index), item, ...list.slice(index)],
    items,
  )

  return {
    shown,
    leavingCount: leaving.length,
    isLeaving: (id: string) => leaving.some(({ item }) => item.id === id),
    /** Call with the delete itself, in the same event. */
    startLeaving(id: string) {
      const index = items.findIndex((i) => i.id === id)
      if (index >= 0) setLeaving((prev) => [...prev, { item: items[index], index }])
    },
    finishLeaving(id: string) {
      setLeaving((prev) => prev.filter(({ item }) => item.id !== id))
    },
  }
}
