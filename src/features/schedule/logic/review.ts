import { exactEndTime, exactShifts } from './exactEnd'
import { buildStationSchedule, typedStartDate } from './generateSchedule'
import { calcStationDurations, recalculateStation } from './scheduling'
import type {
  Citation,
  RoundingAlgorithm,
  Schedule,
  ScheduleStation,
  ScheduledParticipant,
  TimeConfig,
  WizardSession,
  WizardStation,
} from '../../../shared/types'

export type DurationMode = 'endingHour' | 'constantDuration'
export type CitationMode = 'random' | 'collection' | 'manual'

export interface ReviewStation {
  stationConfigId: string
  stationName: string
  items: ScheduledParticipant[]
  startTime: string
  startDate: string
  roundingAlgorithm: RoundingAlgorithm
  /** Mode for this station: 'endingHour' or 'constantDuration'. Defaults to 'endingHour'. */
  durationMode: DurationMode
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

/** The shifts a saved list had, or null once another head count leaves them no meaning. */
function keptShifts({ savedShifts, participants }: WizardStation): number[] | null {
  if (!savedShifts?.length) return null
  if (savedShifts.length === participants.length) return savedShifts
  const [first] = savedShifts
  return savedShifts.every((m) => m === first) ? participants.map(() => first) : null
}

/** Times every station of the session: its own timing if it has one, else the round's. */
export function buildReviewStations(session: WizardSession): ReviewStation[] {
  const { timeConfig } = session
  const participantCounts = session.stations.map((s) => s.participants.length)
  const globalDurations = calcStationDurations({
    ...timeConfig,
    stationParticipantCounts: participantCounts,
  })
  const exact = exactShifts(session.stations, timeConfig, participantCounts)
  const endsExactly = exactEndTime(timeConfig) !== undefined

  return session.stations.map((ws, si) => {
    const roundingAlgorithm = ws.roundingAlgorithm ?? timeConfig.roundingAlgorithm
    const durationMode = session.stationDurationModes?.[ws.config.id] ?? 'endingHour'
    const constantDurationMinutes = session.stationConstantDurations?.[ws.config.id]

    function shifts(): number[] {
      const all = (minutes: number) => ws.participants.map(() => minutes)
      if (durationMode === 'constantDuration' && constantDurationMinutes)
        return all(constantDurationMinutes)
      const kept = keptShifts(ws)
      if (kept) return kept
      if (ws.endTime)
        return recalculateStation(
          ws.participants,
          ws.startTime,
          ws.startDate,
          ws.endTime,
          roundingAlgorithm,
          endsExactly,
        ).map((p) => p.durationMinutes)
      if (exact[si]) return exact[si]
      if (ws.roundingAlgorithm && (timeConfig.endTime || timeConfig.fixedDurationMinutes)) {
        const [own] = calcStationDurations({
          ...timeConfig,
          startTime: ws.startTime,
          roundingAlgorithm,
          stationParticipantCounts: [participantCounts[si]],
        })
        return all(own.roundedDurationMinutes)
      }
      return all(globalDurations[si]?.roundedDurationMinutes ?? 60)
    }

    const minutes = shifts()
    return {
      stationConfigId: ws.config.id,
      stationName: ws.config.name,
      items: buildStationSchedule(
        ws.participants.map(({ name }, i) => ({ name, durationMinutes: minutes[i] })),
        ws.startTime,
        ws.startDate,
      ),
      startTime: ws.startTime,
      startDate: ws.startDate,
      roundingAlgorithm,
      durationMode,
      constantDurationMinutes,
    }
  })
}

/** A station's shift length in words, naming the last shift when only it differs. */
export function describeShifts(minutes: number[]): string {
  const [first, ...rest] = minutes
  const last = rest.pop() ?? first
  if (rest.some((m) => m !== first))
    return `${Math.min(...minutes)} עד ${Math.max(...minutes)} דקות`
  return `${first} דקות${last === first ? '' : ` (האחרון ${last})`}`
}

/**
 * Marks the stations whose saved shifts the round's times alone wouldn't give, so that opening a
 * saved list and creating it again keeps its hours.
 */
export function keepSavedShifts(session: WizardSession, saved: ScheduleStation[]): WizardSession {
  const timed = buildReviewStations(session)
  return {
    ...session,
    stations: session.stations.map((ws, si) => {
      const savedShifts = saved[si].participants.map((p) => p.durationMinutes)
      const same = timed[si].items.every((item, i) => item.durationMinutes === savedShifts[i])
      return same ? ws : { ...ws, savedShifts }
    }),
  }
}

/** Step 2's new times replace a station's own end hour and saved shifts; a new start alone keeps fixed shifts. */
export function dropStationTimes(
  stations: WizardStation[],
  before: TimeConfig,
  after: TimeConfig,
  startChanged: boolean,
): WizardStation[] {
  const lengthsChanged =
    before.endTime !== after.endTime ||
    before.fixedDurationMinutes !== after.fixedDurationMinutes ||
    before.roundingAlgorithm !== after.roundingAlgorithm ||
    exactEndTime(before) !== exactEndTime(after)
  if (!lengthsChanged && !startChanged) return stations
  const keepsShifts =
    !lengthsChanged && after.fixedDurationMinutes !== undefined && !exactEndTime(after)
  return stations.map(({ endTime: _endTime, savedShifts, ...ws }) =>
    keepsShifts && savedShifts ? { ...ws, savedShifts } : ws,
  )
}

/** A station's start date once its hour is edited: unchanged keeps the date, else it follows the round's start. */
export function timingStartDate(
  station: Pick<ReviewStation, 'startTime' | 'startDate'>,
  time: string,
  round: { date: string; startTime: string },
): string {
  return time === station.startTime ? station.startDate : typedStartDate(time, round)
}

/** The session fields the timing modal's settings change for one station. */
export function timingSessionUpdate(
  session: WizardSession,
  stationId: string,
  config: TimingConfig,
): Pick<WizardSession, 'stationDurationModes' | 'stationConstantDurations' | 'stations'> {
  const minutes = config.constantDurationMinutes ?? 0
  const constant = config.durationMode === 'constantDuration' && minutes > 0
  const stationConstantDurations = { ...session.stationConstantDurations }
  if (constant) stationConstantDurations[stationId] = minutes
  else delete stationConstantDurations[stationId]

  return {
    stationDurationModes: {
      ...session.stationDurationModes,
      [stationId]: constant ? 'constantDuration' : 'endingHour',
    },
    stationConstantDurations,
    stations: session.stations.map((ws) => {
      if (ws.config.id !== stationId) return ws
      const { savedShifts: _savedShifts, ...station } = ws
      return {
        ...station,
        startTime: config.startTime ?? ws.startTime,
        startDate: config.startDate ?? ws.startDate,
        roundingAlgorithm: config.roundingAlgorithm ?? ws.roundingAlgorithm,
        endTime: config.endTime || undefined,
      }
    }),
  }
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
  return stations.map((st) => ({
    stationConfigId: st.stationConfigId,
    stationName: st.stationName,
    stationType: 'time-based',
    participants: st.items,
  }))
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
