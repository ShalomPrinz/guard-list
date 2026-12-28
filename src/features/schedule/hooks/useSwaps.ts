import { useEffect, useRef, useState } from 'react'
import { updateScheduleStations } from '../storage/schedules'
import { useWizard } from '../WizardContext'
import { flash } from '../../../shared/ui/motion'
import type { Schedule, ScheduleStation } from '../../../shared/types'

/** What a change replaced, so undo can put it back. `place` names the row or station it changed. */
interface Change {
  place: string
  before: Pick<Schedule, 'stations' | 'customWhatsAppText'>
  outBefore: ReadonlySet<string>
}

/** Saves each change to a list's guards at once, and takes back those made on this visit, last first. */
export function useSwaps(schedule: Schedule | undefined) {
  const { session, resetSession } = useWizard()
  const [changes, setChanges] = useState<Change[]>([])
  // Whoever left the list here stays out of the draw, or the next swap could bring him back.
  const [out, setOut] = useState<ReadonlySet<string>>(new Set())
  const [touched, setTouched] = useState<{ place: string } | null>(null)
  const places = useRef(new Map<string, HTMLElement>())

  useEffect(() => {
    const el = touched && places.current.get(touched.place)
    if (!el) return
    // An undo may change a row far from the button
    el.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    flash(el)
  }, [touched])

  function save(next: Change['before'], nextOut: ReadonlySet<string>, place: string) {
    updateScheduleStations(schedule!.id, next)
    setOut(nextOut)
    setTouched({ place })
    // A session still holding this list would reopen it with the old names
    if (session?.createdScheduleId === schedule!.id) resetSession()
  }

  return {
    out,
    canUndo: changes.length > 0,
    /** Saves the stations without `gone`, who left them, and flashes `place`. */
    change(stations: ScheduleStation[], gone: string, place: string) {
      setChanges([...changes, { place, before: schedule!, outBefore: out }])
      save({ stations }, new Set(out).add(gone), place)
    },
    undo() {
      const last = changes[changes.length - 1]
      setChanges(changes.slice(0, -1))
      save(last.before, last.outBefore, last.place)
    },
    /** The ref of a row or station a change can flash. */
    placeRef: (place: string) => (el: HTMLElement | null) => {
      if (el) places.current.set(place, el)
      else places.current.delete(place)
    },
  }
}
