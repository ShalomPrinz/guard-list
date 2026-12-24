import type {
  Group,
  Schedule,
  ShortListWizardSession,
  StationConfig,
  TimeConfig,
  WizardSession,
  WizardStation,
} from '../../../shared/types'
import { stationEnd } from './continueRound'
import { typedStartDate } from './generateSchedule'

export interface StationForm {
  id: string
  name: string
}

export type NewStationTime =
  { type: 'custom'; time: string } | { type: 'inherit'; stationConfigId: string }

export const FIXED_COUNTS = [1, 2, 3, 4] as const

export type Step1Validation = { ok: false; error: string } | { ok: true; group: Group }

export function defaultStationForm(index: number, saved?: StationConfig): StationForm {
  return {
    id: saved?.id ?? crypto.randomUUID(),
    name: saved?.name ?? `עמדה ${index + 1}`,
  }
}

export const ALL_HOME_ERROR = 'כל חברי הקבוצה מסומנים כ"בית". יש לסמן לפחות חבר אחד כ"בסיס".'

export function countBaseMembers(group: Group): number {
  return group.members.filter((m) => m.availability === 'base').length
}

/** The error that blocks creating a round when the group exists and has no base member, else null. */
export function groupAvailabilityError(group: Group | undefined): string | null {
  return group && countBaseMembers(group) === 0 ? ALL_HOME_ERROR : null
}

/** The session's station count when it has stations, else the saved config's, else one. */
export function initialStationCount(sessionStationCount: number | undefined, savedCount: number) {
  return sessionStationCount ? sessionStationCount : savedCount > 0 ? savedCount : 1
}

export function initialStationForms(
  isShortList: boolean,
  shortListSession: ShortListWizardSession | null,
  session: WizardSession | null,
  count: number,
  savedConfigs: StationConfig[],
): StationForm[] {
  if (isShortList && shortListSession?.stations.length) {
    return shortListSession.stations.map((s) => ({
      id: s.id,
      name: s.name,
    }))
  }
  if (!isShortList && session?.stations.length) {
    return session.stations.map((s) => ({
      id: s.config.id,
      name: s.config.name,
    }))
  }
  return Array.from({ length: count }, (_, i) => defaultStationForm(i, savedConfigs[i]))
}

/** Trims or extends the forms to `count`, filling new slots from the saved configs; same array when unchanged. */
export function resizeStationForms(
  prev: StationForm[],
  count: number,
  savedConfigs: StationConfig[],
): StationForm[] {
  if (count === prev.length) return prev
  if (count < prev.length) return prev.slice(0, count)
  const extra = Array.from({ length: count - prev.length }, (_, i) => {
    const idx = prev.length + i
    return defaultStationForm(idx, savedConfigs[idx])
  })
  return [...prev, ...extra]
}

/** Parses the custom count input; a number is clamped to 1–10, anything else is kept as typed with no count. */
export function parseCustomCount(val: string): { customStr: string; count: number | null } {
  const n = parseInt(val, 10)
  if (isNaN(n)) return { customStr: val, count: null }
  const clamped = Math.min(Math.max(n, 1), 10)
  return { customStr: String(clamped), count: clamped }
}

export function customStartTime(sel: NewStationTime | undefined, sessionStartTime?: string) {
  return sel?.type === 'custom' ? sel.time : (sessionStartTime ?? '20:00')
}

export function stationFormName(forms: StationForm[], form: StationForm): string {
  return form.name.trim() || `עמדה ${forms.indexOf(form) + 1}`
}

export function buildStationConfigs(forms: StationForm[]): StationConfig[] {
  return forms.map((f) => ({
    id: f.id,
    name: stationFormName(forms, f),
    type: 'time-based' as const,
  }))
}

export function validateStep1(
  groups: Group[],
  selectedGroupId: string,
  isContinueMode: boolean,
  stationForms: StationForm[],
  sessionStationIds: Set<string>,
  newStationTimes: Record<string, NewStationTime>,
): Step1Validation {
  if (!selectedGroupId) return { ok: false, error: 'יש לבחור קבוצה' }
  const group = groups.find((g) => g.id === selectedGroupId)
  if (!group) return { ok: false, error: 'קבוצה לא נמצאה' }
  if (countBaseMembers(group) === 0) {
    return { ok: false, error: ALL_HOME_ERROR }
  }

  // An unset selection on a new station means the default custom time, which is valid
  if (isContinueMode) {
    for (const f of stationForms.filter((f) => !sessionStationIds.has(f.id))) {
      const sel = newStationTimes[f.id]
      if (sel?.type === 'custom' && !sel.time) {
        return { ok: false, error: 'יש להזין שעת התחלה לעמדה החדשה' }
      }
      if (sel?.type === 'inherit' && !sel.stationConfigId) {
        return { ok: false, error: 'יש לבחור עמדה קיימת' }
      }
    }
  }
  return { ok: true, group }
}

/** Keeps the settings, and the saved list being edited unless the group changed, which makes it another list. */
export function buildShortListSession(
  groupId: string,
  stations: StationConfig[],
  prev: ShortListWizardSession | null,
): ShortListWizardSession {
  return {
    groupId,
    stations,
    startHour: prev?.startHour ?? 14,
    startMinute: prev?.startMinute ?? 0,
    minutesPerWarrior: prev?.minutesPerWarrior ?? 60,
    numberOfWarriors: prev?.numberOfWarriors ?? 1,
    name: prev?.name ?? 'רשימת שמירה',
    ...(prev?.createdScheduleId && prev.groupId === groupId
      ? { createdScheduleId: prev.createdScheduleId }
      : {}),
  }
}

/** Builds the wizard's stations; participants stay empty until Step 3. */
export function buildWizardStations(
  forms: StationForm[],
  session: WizardSession | null,
  newStationTimes: Record<string, NewStationTime>,
  parentSchedule: Schedule | undefined,
  defaultTimeConfig: TimeConfig,
  today: string,
): WizardStation[] {
  const continued = session?.mode === 'continue' ? session : null
  return forms.map((f) => {
    // Only the exact ID matches a previous-round station, never the index
    const existing = continued?.stations.find((s) => s.config.id === f.id)
    let startTime: string
    let startDate: string

    if (existing) {
      startTime = existing.startTime
      startDate = existing.startDate
    } else if (continued) {
      const sel = newStationTimes[f.id]
      if (!sel || sel.type === 'custom') {
        startTime = sel?.time || continued.timeConfig.startTime
        startDate = typedStartDate(startTime, {
          date: continued.date,
          startTime: continued.timeConfig.startTime,
        })
      } else if (parentSchedule) {
        const prevSt = parentSchedule.stations.find(
          (s) => s.stationConfigId === sel.stationConfigId,
        )
        const prevEnd = prevSt ? stationEnd(prevSt) : null
        startTime = prevEnd?.time ?? continued.timeConfig.startTime
        startDate = prevEnd?.date ?? continued.date
      } else {
        startTime = continued.timeConfig.startTime
        startDate = continued.date
      }
    } else {
      // Step 2 overwrites these if the user changes the start time
      startTime = session?.timeConfig.startTime ?? defaultTimeConfig.startTime
      startDate = session?.date ?? today
    }

    return {
      config: { id: f.id, name: stationFormName(forms, f), type: 'time-based' },
      participants: [],
      startTime,
      startDate,
    }
  })
}

/** Keeps the time config, name and date when the group is unchanged; resets them otherwise. */
export function buildWizardSession(
  session: WizardSession | null,
  group: Group,
  stations: WizardStation[],
  defaultTimeConfig: TimeConfig,
  today: string,
): WizardSession {
  const sameGroup = session?.groupId === group.id ? session : null
  const continued = session?.mode === 'continue' ? session : null
  return {
    mode: continued ? 'continue' : 'new',
    groupId: group.id,
    groupName: group.name,
    stations,
    timeConfig: sameGroup?.timeConfig ? sameGroup.timeConfig : { ...defaultTimeConfig },
    scheduleName: sameGroup ? (sameGroup.scheduleName ?? '') : '',
    date: sameGroup ? (sameGroup.date ?? today) : today,
    ...(continued ? { parentScheduleId: continued.parentScheduleId } : {}),
    ...(continued ? { continueEndTimeMode: continued.continueEndTimeMode } : {}),
  }
}
