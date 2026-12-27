import { arrayMove } from '@dnd-kit/sortable'
import { exactEndTime, exactShifts } from './exactEnd'
import { buildStationSchedule, typedStartDate } from './generateSchedule'
import {
  parseTimeToMinutes,
  minutesToTime,
  calcStationDurations,
  recalculateStation,
  recalculateStationWithMode,
} from './scheduling'
import type {
  Citation,
  RoundingAlgorithm,
  Schedule,
  ScheduleStation,
  ScheduledParticipant,
  TimeConfig,
  WizardSession,
} from '../../../shared/types'

export type DurationMode = 'endingHour' | 'constantDuration'
export type CitationMode = 'random' | 'collection' | 'manual'

export interface ReviewItem {
  id: string
  name: string
  durationMinutes: number
  startTime: string
  endTime: string
  date: string
}

export interface ReviewStation {
  stationConfigId: string
  stationName: string
  items: ReviewItem[]
  startTime: string
  startDate: string
  roundingAlgorithm: RoundingAlgorithm
  /** Set when the user manually edits end time for this station in the timing modal. */
  endTimeOverride?: string
  /** Mode for this station: 'endingHour' or 'constantDuration'. Defaults to 'endingHour'. */
  durationMode: DurationMode
  /** The round ends at an exact hour, so an end time set here is exact too. */
  exactEnd?: boolean
  /** Duration in minutes for 'constantDuration' mode. */
  constantDurationMinutes?: number
}

export interface TimingConfig {
  startTime?: string
  startDate?: string
  endTime?: string
  roundingAlgorithm?: RoundingAlgorithm
  durationMode?: DurationMode
  constantDurationMinutes?: number
}

type Recalculated = {
  name: string
  durationMinutes: number
  startTime: string
  endTime: string
  date: string
}

function toItems(
  recalculated: Recalculated[],
  prev: ReviewItem[],
  fallbackId: (j: number) => string,
): ReviewItem[] {
  return recalculated.map((sp, j) => ({
    id: prev[j]?.id ?? fallbackId(j),
    name: sp.name,
    durationMinutes: sp.durationMinutes,
    startTime: sp.startTime,
    endTime: sp.endTime,
    date: sp.date,
  }))
}

/** Re-chains start/end times and dates from the station start, keeping each item's duration. */
export function recomputeTimes(
  items: ReviewItem[],
  startTime: string,
  startDate: string,
): ReviewItem[] {
  let absMinutes = parseTimeToMinutes(startTime)
  return items.map((item) => {
    const dayOffset = Math.floor(absMinutes / 1440)
    const pStartTime = minutesToTime(absMinutes % 1440)
    const endAbs = absMinutes + item.durationMinutes
    const pEndTime = minutesToTime(endAbs % 1440)
    absMinutes = endAbs
    const [y, m, d] = startDate.split('-').map(Number)
    const dateObj = new Date(Date.UTC(y, m - 1, d + dayOffset))
    const date = dateObj.toISOString().split('T')[0]
    return { ...item, startTime: pStartTime, endTime: pEndTime, date }
  })
}

export function buildReviewStations(session: WizardSession): ReviewStation[] {
  const participantCounts = session.stations.map((s) => s.participants.length)

  const globalDurations = calcStationDurations({
    startTime: session.timeConfig.startTime,
    endTime: session.timeConfig.endTime,
    fixedDurationMinutes: session.timeConfig.fixedDurationMinutes,
    roundingAlgorithm: session.timeConfig.roundingAlgorithm,
    unevenMode: session.timeConfig.unevenMode,
    stationParticipantCounts: participantCounts,
  })

  const exact = exactShifts(session.stations, session.timeConfig, participantCounts)

  return session.stations.map((ws, si) => {
    const stationRounding = ws.roundingAlgorithm ?? session.timeConfig.roundingAlgorithm
    const durationMode = session.stationDurationModes?.[ws.config.id] ?? 'endingHour'
    const constantDurationMinutes = session.stationConstantDurations?.[ws.config.id]

    let durationMinutes: number
    if (durationMode === 'constantDuration' && constantDurationMinutes) {
      durationMinutes = constantDurationMinutes
    } else if (
      ws.roundingAlgorithm &&
      (session.timeConfig.endTime || session.timeConfig.fixedDurationMinutes)
    ) {
      const count = participantCounts[si] ?? 0
      const stationDurations = calcStationDurations({
        startTime: ws.startTime,
        endTime: session.timeConfig.endTime,
        fixedDurationMinutes: session.timeConfig.fixedDurationMinutes,
        roundingAlgorithm: stationRounding,
        unevenMode: session.timeConfig.unevenMode,
        stationParticipantCounts: [count],
      })
      durationMinutes = stationDurations[0]?.roundedDurationMinutes ?? 60
    } else {
      durationMinutes = globalDurations[si]?.roundedDurationMinutes ?? 60
    }
    const shifts = durationMode === 'constantDuration' ? null : exact[si]

    const partsWithDuration = ws.participants.map((p, i) => ({
      name: p.name,
      durationMinutes: shifts?.[i] ?? durationMinutes,
    }))
    const scheduled = buildStationSchedule(partsWithDuration, ws.startTime, ws.startDate)

    return {
      stationConfigId: ws.config.id,
      stationName: ws.config.name,
      items: scheduled.map((sp, i) => ({
        id: `${ws.config.id}-${i}`,
        name: sp.name,
        durationMinutes: sp.durationMinutes,
        startTime: sp.startTime,
        endTime: sp.endTime,
        date: sp.date,
      })),
      startTime: ws.startTime,
      startDate: ws.startDate,
      roundingAlgorithm: stationRounding,
      durationMode,
      exactEnd: exactEndTime(session.timeConfig) !== undefined,
      constantDurationMinutes,
    }
  })
}

export function renameItem(
  stations: ReviewStation[],
  itemId: string,
  name: string,
): ReviewStation[] {
  return stations.map((st) => ({
    ...st,
    items: st.items.map((it) => (it.id === itemId ? { ...it, name } : it)),
  }))
}

export function changeItemDuration(
  stations: ReviewStation[],
  itemId: string,
  stationId: string,
  minutes: number,
): ReviewStation[] {
  return stations.map((st) => {
    if (st.stationConfigId !== stationId) return st
    const newItems = st.items.map((it) =>
      it.id === itemId ? { ...it, durationMinutes: minutes } : it,
    )
    return { ...st, items: recomputeTimes(newItems, st.startTime, st.startDate) }
  })
}

/**
 * Appends a participant with the last item's duration; `idSuffix` keeps the new id unique.
 * In a list with an exact end the station is timed again, since its last shift may be a short one.
 */
export function addItem(
  stations: ReviewStation[],
  stationId: string,
  name: string,
  idSuffix: number,
  timeConfig: TimeConfig,
): ReviewStation[] {
  const added = stations.map((st) => {
    if (st.stationConfigId !== stationId) return st
    const lastItem = st.items[st.items.length - 1]
    const newItem: ReviewItem = {
      id: `${stationId}-add-${idSuffix}`,
      name,
      durationMinutes: lastItem?.durationMinutes ?? 60,
      startTime: '',
      endTime: '',
      date: st.startDate,
    }
    return { ...st, items: recomputeTimes([...st.items, newItem], st.startTime, st.startDate) }
  })
  const timed = retimeStations(added, timeConfig)
  return added.map((st, i) => (st.exactEnd && st.stationConfigId === stationId ? timed[i] : st))
}

/** A station's start date once its hour is edited: unchanged keeps the date, else it follows the round's start. */
export function timingStartDate(
  station: Pick<ReviewStation, 'startTime' | 'startDate'>,
  time: string,
  round: { date: string; startTime: string },
): string {
  return time === station.startTime ? station.startDate : typedStartDate(time, round)
}

/** Applies the timing modal's settings to one station and recalculates its items. */
export function applyTimingConfig(
  stations: ReviewStation[],
  stationId: string,
  config: TimingConfig,
): ReviewStation[] {
  return stations.map((st) => {
    if (st.stationConfigId !== stationId) return st
    const resolvedRounding = config.roundingAlgorithm ?? st.roundingAlgorithm
    const newStartTime = config.startTime ?? st.startTime
    const newStartDate = config.startDate ?? st.startDate
    const newDurationMode = config.durationMode ?? st.durationMode
    const newConstantDuration = config.constantDurationMinutes ?? st.constantDurationMinutes
    const parts = st.items.map((it) => ({ name: it.name }))
    const fallbackId = (j: number) => `${stationId}-recalc-${j}`
    if (parts.length === 0)
      return {
        ...st,
        roundingAlgorithm: resolvedRounding,
        startTime: newStartTime,
        startDate: newStartDate,
        durationMode: newDurationMode,
        constantDurationMinutes: newConstantDuration,
      }

    if (newDurationMode === 'constantDuration' && newConstantDuration) {
      const recalculated = recalculateStationWithMode(
        parts,
        newStartTime,
        newStartDate,
        'constantDuration',
        newConstantDuration,
        resolvedRounding,
      )
      return {
        ...st,
        items: toItems(recalculated, st.items, fallbackId),
        startTime: newStartTime,
        startDate: newStartDate,
        roundingAlgorithm: resolvedRounding,
        durationMode: newDurationMode,
        constantDurationMinutes: newConstantDuration,
        endTimeOverride: undefined,
      }
    } else if (config.endTime) {
      const recalculated = recalculateStation(
        parts,
        newStartTime,
        newStartDate,
        config.endTime,
        resolvedRounding,
        st.exactEnd,
      )
      return {
        ...st,
        items: toItems(recalculated, st.items, fallbackId),
        startTime: newStartTime,
        startDate: newStartDate,
        roundingAlgorithm: resolvedRounding,
        durationMode: 'endingHour',
        constantDurationMinutes: undefined,
        endTimeOverride: config.endTime,
      }
    }

    return {
      ...st,
      items: recomputeTimes(st.items, newStartTime, newStartDate),
      startTime: newStartTime,
      startDate: newStartDate,
      roundingAlgorithm: resolvedRounding,
      durationMode: newDurationMode,
      constantDurationMinutes: newConstantDuration,
    }
  })
}

/** The session fields a timing change writes back, so Back and a later visit keep it. */
export function timingSessionUpdate(
  session: WizardSession,
  stationId: string,
  config: TimingConfig,
): Pick<WizardSession, 'stationDurationModes' | 'stationConstantDurations' | 'stations'> {
  const stationDurationModes = {
    ...session.stationDurationModes,
    [stationId]: config.durationMode ?? 'endingHour',
  }
  const stationConstantDurations = { ...session.stationConstantDurations }
  if (config.constantDurationMinutes !== undefined) {
    stationConstantDurations[stationId] = config.constantDurationMinutes
  } else {
    delete stationConstantDurations[stationId]
  }
  const stations = session.stations.map((ws) => {
    if (ws.config.id !== stationId) return ws
    const updated = { ...ws }
    if (config.startTime) updated.startTime = config.startTime
    if (config.startDate) updated.startDate = config.startDate
    if (config.roundingAlgorithm) updated.roundingAlgorithm = config.roundingAlgorithm
    return updated
  })
  return { stationDurationModes, stationConstantDurations, stations }
}

/** Drag-over: moves the dragged item into the hovered station so its items part to preview the drop. */
export function moveAcrossStations(
  stations: ReviewStation[],
  activeId: string,
  overId: string,
): ReviewStation[] {
  const srcIdx = stations.findIndex((st) => st.items.some((i) => i.id === activeId))
  if (srcIdx === -1) return stations

  let dstIdx = stations.findIndex((st) => st.items.some((i) => i.id === overId))
  if (dstIdx === -1) dstIdx = stations.findIndex((st) => st.stationConfigId === overId)
  if (dstIdx === -1 || dstIdx === srcIdx) return stations

  const activeItem = stations[srcIdx].items.find((i) => i.id === activeId)
  if (!activeItem) return stations

  return stations.map((st, idx) => {
    if (idx === srcIdx) return { ...st, items: st.items.filter((i) => i.id !== activeId) }
    if (idx === dstIdx) {
      const items = [...st.items]
      const pos = items.findIndex((i) => i.id === overId)
      if (pos >= 0) items.splice(pos, 0, activeItem)
      else items.push(activeItem)
      return { ...st, items }
    }
    return st
  })
}

/**
 * Drag-end: finalizes the sort and recalculates every station's durations, since counts may have changed.
 * Returns 'empty-source' when a cross-station move would leave its source station empty, or null when the item is gone.
 */
export function finalizeDrag(
  stations: ReviewStation[],
  snapshot: ReviewStation[] | null,
  activeId: string,
  overId: string,
  timeConfig: TimeConfig,
): ReviewStation[] | 'empty-source' | null {
  const curStIdx = stations.findIndex((st) => st.items.some((i) => i.id === activeId))
  if (curStIdx === -1) return null

  const curStation = stations[curStIdx]

  const originalStation = snapshot?.find((st) => st.items.some((i) => i.id === activeId))
  if (originalStation && originalStation.stationConfigId !== curStation.stationConfigId) {
    const srcSnap = snapshot?.find((st) => st.stationConfigId === originalStation.stationConfigId)
    if (srcSnap && srcSnap.items.length <= 1) return 'empty-source'
  }

  const oldIdx = curStation.items.findIndex((i) => i.id === activeId)
  const newIdx = curStation.items.findIndex((i) => i.id === overId)
  let reordered = stations
  if (oldIdx >= 0 && newIdx >= 0 && oldIdx !== newIdx) {
    reordered = stations.map((st, i) =>
      i === curStIdx ? { ...st, items: arrayMove(st.items, oldIdx, newIdx) } : st,
    )
  }

  return retimeStations(reordered, timeConfig)
}

/**
 * Gives every station the shifts its head count calls for. Stations with a constant duration or a
 * user-set end time keep their own timing; the rest use the session config.
 */
function retimeStations(stations: ReviewStation[], timeConfig: TimeConfig): ReviewStation[] {
  const counts = stations.map((s) => s.items.length)
  const exact = exactShifts(stations, timeConfig, counts)
  const durations = calcStationDurations({
    startTime: timeConfig.startTime,
    endTime: timeConfig.endTime,
    fixedDurationMinutes: timeConfig.fixedDurationMinutes,
    roundingAlgorithm: timeConfig.roundingAlgorithm,
    unevenMode: timeConfig.unevenMode,
    stationParticipantCounts: counts,
  })

  return stations.map((st, idx) => {
    const fallbackId = (j: number) => `${st.stationConfigId}-drag-${j}`
    if (
      st.durationMode === 'constantDuration' &&
      st.constantDurationMinutes &&
      st.items.length > 0
    ) {
      const parts = st.items.map((it) => ({ name: it.name }))
      const recalculated = recalculateStationWithMode(
        parts,
        st.startTime,
        st.startDate,
        'constantDuration',
        st.constantDurationMinutes,
        st.roundingAlgorithm,
      )
      return { ...st, items: toItems(recalculated, st.items, fallbackId) }
    } else if (st.endTimeOverride && st.items.length > 0) {
      const parts = st.items.map((it) => ({ name: it.name }))
      const recalculated = recalculateStation(
        parts,
        st.startTime,
        st.startDate,
        st.endTimeOverride,
        st.roundingAlgorithm,
        st.exactEnd,
      )
      return { ...st, items: toItems(recalculated, st.items, fallbackId) }
    }
    const dur = durations[idx]?.roundedDurationMinutes ?? 60
    const newItems = st.items.map((it, j) => ({
      ...it,
      durationMinutes: exact[idx]?.[j] ?? dur,
    }))
    return { ...st, items: recomputeTimes(newItems, st.startTime, st.startDate) }
  })
}

/** Writes the review's participants and start times back onto the session's stations. */
export function toWizardStations(
  sessionStations: WizardSession['stations'],
  stations: ReviewStation[],
): WizardSession['stations'] {
  return sessionStations.map((ws) => {
    const rs = stations.find((s) => s.stationConfigId === ws.config.id)
    if (!rs) return ws
    return {
      ...ws,
      participants: rs.items.map((item) => ({ name: item.name })),
      startTime: rs.startTime,
      startDate: rs.startDate,
    }
  })
}

export function durationSettings(
  stations: ReviewStation[],
): Required<Pick<WizardSession, 'stationDurationModes' | 'stationConstantDurations'>> {
  const stationDurationModes: Record<string, DurationMode> = {}
  const stationConstantDurations: Record<string, number> = {}
  stations.forEach((rs) => {
    stationDurationModes[rs.stationConfigId] = rs.durationMode
    if (rs.constantDurationMinutes) {
      stationConstantDurations[rs.stationConfigId] = rs.constantDurationMinutes
    }
  })
  return { stationDurationModes, stationConstantDurations }
}

/** The quote a schedule gets: the picked citation in random/collection mode, the typed one in manual mode. */
export function resolveCitation(
  mode: CitationMode,
  selected: Citation | null,
  quote: string,
  quoteAuthor: string,
): { quote?: string; quoteAuthor?: string; citationId?: string } {
  if ((mode === 'random' || mode === 'collection') && selected) {
    return {
      quote: selected.text,
      quoteAuthor: selected.author || undefined,
      citationId: selected.id,
    }
  }
  if (mode === 'manual') {
    return { quote: quote.trim() || undefined, quoteAuthor: quoteAuthor.trim() || undefined }
  }
  return {}
}

export function toScheduleStations(stations: ReviewStation[]): ScheduleStation[] {
  return stations.map((st) => {
    const participants: ScheduledParticipant[] = st.items.map((item) => ({
      name: item.name,
      startTime: item.startTime,
      endTime: item.endTime,
      date: item.date,
      durationMinutes: item.durationMinutes,
    }))
    return {
      stationConfigId: st.stationConfigId,
      stationName: st.stationName,
      stationType: 'time-based',
      participants,
    }
  })
}

export function buildReviewSchedule(args: {
  id: string
  name: string
  createdAt: string
  session: WizardSession
  stations: ScheduleStation[]
  quote?: string
  quoteAuthor?: string
}): Schedule {
  const { id, name, createdAt, session, stations, quote, quoteAuthor } = args
  return {
    id,
    name,
    groupId: session.groupId,
    createdAt,
    date: session.date,
    parentScheduleId: session.parentScheduleId,
    stations,
    unevenDistributionMode: session.timeConfig.unevenMode,
    ...(session.timeConfig.commandersOut
      ? { commandersOut: session.timeConfig.commandersOut }
      : {}),
    ...(session.timeConfig.commanderGuards
      ? { commanderGuards: session.timeConfig.commanderGuards }
      : {}),
    ...(session.timeConfig.limit ? { roundLimit: session.timeConfig.limit } : {}),
    ...(exactEndTime(session.timeConfig) ? { timeConfig: session.timeConfig } : {}),
    quote,
    quoteAuthor,
  }
}
