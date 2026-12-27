import type { Schedule, ShortListWizardSession } from '../../../shared/types'
import { localToday } from '../../../shared/logic/formatting'
import { buildStationSchedule } from '../../schedule/logic/generateSchedule'
import { drawnNames } from './nameDraw'

/**
 * Gives the drawn names their hours, in the order drawn.
 * `previous` is the saved list being edited: the new one takes over its id, name and date.
 */
export function generateShortListSchedule(
  session: ShortListWizardSession,
  previous?: Schedule,
): Schedule {
  const { stations, startHour, startMinute, minutesPerWarrior: durationMinutes } = session
  const date = previous?.date ?? localToday()
  const startTime = `${String(startHour).padStart(2, '0')}:${String(startMinute).padStart(2, '0')}`

  return {
    id: previous?.id ?? crypto.randomUUID(),
    name: previous?.name || session.name || 'רשימת שמירה',
    groupId: session.groupId,
    createdAt: new Date().toISOString(),
    date,
    createdFromShortList: true,
    stations: drawnNames(session).map((names, si) => ({
      stationConfigId: stations[si].id,
      stationName: stations[si].name.trim() || (stations.length > 1 ? `עמדה ${si + 1}` : 'עמדה'),
      stationType: 'time-based',
      participants: buildStationSchedule(
        names.map((name) => ({ name, durationMinutes })),
        startTime,
        date,
      ),
    })),
    unevenDistributionMode: 'equal-duration',
  }
}
