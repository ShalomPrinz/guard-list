import type { Group, Schedule, ShortListWizardSession } from '../../../shared/types'
import { shuffleArray } from '../../schedule/logic/generateSchedule'

const baseNames = (group: Group | undefined): string[] =>
  (group?.members ?? []).filter((m) => m.availability === 'base').map((m) => m.name)

/** A new draw with one post still to be named and one warrior. */
export function newDraw(group: Group): ShortListWizardSession {
  return {
    groupId: group.id,
    stations: [{ id: crypto.randomUUID(), name: '', type: 'time-based' }],
    drawOrder: shuffleArray(baseNames(group)),
    numberOfWarriors: 1,
    startHour: 14,
    startMinute: 0,
    minutesPerWarrior: 60,
    name: 'רשימת שמירה',
  }
}

/** Draws again from everyone at base in the group, or from the same names when a saved list's group is
 *  gone. Another group makes it another list, not an edit. */
export function drawFrom(
  session: ShortListWizardSession,
  group: Group | undefined,
): ShortListWizardSession {
  const groupId = group?.id ?? session.groupId
  return {
    ...session,
    groupId,
    drawOrder: shuffleArray(group ? baseNames(group) : session.drawOrder),
    createdScheduleId: groupId === session.groupId ? session.createdScheduleId : undefined,
  }
}

/** Reopens a saved list with its own people first, in their order, and the rest of the group after them. */
export function sessionFromSchedule(
  schedule: Schedule,
  group: Group | undefined,
): ShortListWizardSession | null {
  const { stations } = schedule
  if (!schedule.createdFromShortList || stations.length === 0) return null

  const first = stations[0].participants[0]
  const [startHour, startMinute] = (first?.startTime ?? '14:00').split(':').map(Number)
  const numberOfWarriors = stations[0].participants.length
  const listed = Array.from({ length: numberOfWarriors }, (_, i) =>
    stations.flatMap((st) => st.participants[i]?.name ?? []),
  ).flat()

  return {
    groupId: schedule.groupId,
    stations: stations.map((st) => ({
      id: st.stationConfigId,
      name: st.stationName,
      type: 'time-based',
    })),
    drawOrder: [
      ...listed,
      ...shuffleArray(baseNames(group).filter((name) => !listed.includes(name))),
    ],
    numberOfWarriors,
    startHour,
    startMinute,
    minutesPerWarrior: first?.durationMinutes ?? 60,
    name: schedule.name,
    createdScheduleId: schedule.id,
  }
}

export function maxWarriors({ drawOrder, stations }: ShortListWizardSession): number {
  return Math.floor(drawOrder.length / stations.length)
}

/** Warriors per station: as many as asked for, or as there are. */
export function warriorCount(session: ShortListWizardSession): number {
  return Math.min(session.numberOfWarriors, maxWarriors(session))
}

/** The names drawn for each station, dealt round-robin so another warrior never moves the others. */
export function drawnNames(session: ShortListWizardSession): string[][] {
  const { drawOrder, stations } = session
  const drawn = drawOrder.slice(0, warriorCount(session) * stations.length)
  return stations.map((_, si) => drawn.filter((_name, i) => i % stations.length === si))
}

/** The names alone for WhatsApp, each post's under its own; a post left unnamed has no title line. */
export function formatDrawForWhatsApp(session: ShortListWizardSession): string {
  return drawnNames(session)
    .map((names, si) => {
      const post = session.stations[si].name.trim()
      return [...(post ? [`📍 ${post}`] : []), ...names].join('\n')
    })
    .join('\n\n')
}
