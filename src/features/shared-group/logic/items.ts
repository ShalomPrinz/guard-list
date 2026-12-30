import type {
  Birthday,
  CommanderRank,
  Group,
  Member,
  MemberDetails,
  Schedule,
  ScheduledParticipant,
  ScheduleStation,
} from '../../../shared/types'
import { daysInMonth } from '../../groups/logic/details'
import { isCommander } from '../../groups/logic/roles'

// A shared group as the server keeps it: separate items, so two people's changes to different things
// never meet. docs/SHARED-GROUPS.md lists the keys.

export type ItemValue = Record<string, unknown>
export type Items = Map<string, ItemValue>

/** An item of the server's answer. */
export interface ReceivedItem {
  key: string
  value?: ItemValue
  deleted?: boolean
}

export interface ItemChange {
  key: string
  deleted?: true
}

/** All that one phone holds of one shared group. */
export interface GroupCopy {
  group: Group | null
  lists: Schedule[] // of this group only
  places: Record<string, number>
  uncounted: string[]
}

/** `member` says that the person exists; `{}` in any other kind is its default, as is no item at all. */
const MEMBER_KINDS = ['member', 'role', 'away', 'birthday', 'habits', 'note'] as const

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function splitKey(key: string): [kind: string, id: string] {
  const colon = key.indexOf(':')
  return colon < 0 ? [key, ''] : [key.slice(0, colon), key.slice(colon + 1)]
}

/** Adds a place after all others of its kind to an item that has none, `from` at the least. */
export function givePlace(places: Record<string, number>, key: string, from = 0): void {
  if (key in places) return
  const [kind] = splitKey(key)
  let last = -1
  for (const [other, place] of Object.entries(places)) {
    if (other.startsWith(`${kind}:`) && place > last) last = place
  }
  places[key] = Math.max(from, last + 1)
}

/** A list's place is a time, so that a phone can put it among the lists of its other groups. */
export const listTime = (list: Schedule) => Date.parse(list.createdAt) || 0

/** The copy with a place for every member and list, in the order they have here. */
export function withPlaces(copy: GroupCopy): GroupCopy {
  const places = { ...copy.places }
  for (const m of copy.group?.members ?? []) givePlace(places, `member:${m.id}`)
  for (const l of copy.lists) givePlace(places, `list:${l.id}`, listTime(l))
  return { ...copy, places }
}

function memberValue(kind: string, m: Member, places: Record<string, number>): ItemValue {
  const { birthday, habits, note } = m.details ?? {}
  if (kind === 'member') return { name: m.name, place: places[`member:${m.id}`] ?? 0 }
  if (kind === 'role') {
    if (!isCommander(m)) return {}
    return { role: 'commander', ...(m.commanderRank && { commanderRank: m.commanderRank }) }
  }
  if (kind === 'away') return m.availability === 'home' ? { availability: 'home' } : {}
  if (kind === 'birthday') return birthday ? { ...birthday } : {}
  if (kind === 'habits') return habits?.length ? { habits } : {}
  return note ? { note } : {}
}

/** The value an item has in this copy; null when the copy doesn't have the person or list it is about. */
export function itemValue(key: string, copy: GroupCopy): ItemValue | null {
  const { group, lists, places, uncounted } = copy
  const [kind, id] = splitKey(key)
  if (kind === 'group') return group && { name: group.name, createdAt: group.createdAt }
  if (kind === 'list' || kind === 'hours') {
    const list = lists.find((l) => l.id === id)
    if (!list) return null
    return kind === 'list'
      ? { list, place: places[key] ?? 0 }
      : { counted: !uncounted.includes(id) }
  }
  const member = group?.members.find((m) => m.id === id)
  return member ? memberValue(kind, member, places) : null
}

/** Every item of the copy that isn't the default of its kind. */
export function toItems(copy: GroupCopy): Items {
  const { group, lists, places, uncounted } = copy
  const items: Items = new Map()
  if (group) items.set('group', { name: group.name, createdAt: group.createdAt })
  for (const m of group?.members ?? []) {
    for (const kind of MEMBER_KINDS) {
      const value = memberValue(kind, m, places)
      if (Object.keys(value).length > 0) items.set(`${kind}:${m.id}`, value)
    }
  }
  for (const l of lists) {
    items.set(`list:${l.id}`, { list: l, place: places[`list:${l.id}`] ?? 0 })
    if (uncounted.includes(l.id)) items.set(`hours:${l.id}`, { counted: false })
  }
  return items
}

/** The items an edit of the group changed. */
export function groupChanges(before: Group, after: Group): ItemChange[] {
  const changes: ItemChange[] = []
  if (before.name !== after.name) changes.push({ key: 'group' })
  const old = new Map(before.members.map((m) => [m.id, m]))
  for (const m of after.members) {
    const was = old.get(m.id)
    old.delete(m.id)
    for (const kind of MEMBER_KINDS) {
      const value = memberValue(kind, m, {})
      const isChanged = was
        ? !same(value, memberValue(kind, was, {}))
        : Object.keys(value).length > 0
      if (isChanged) changes.push({ key: `${kind}:${m.id}` })
    }
  }
  // Every kind, as the others may have filled in one this phone hasn't seen yet
  for (const id of old.keys()) {
    for (const kind of MEMBER_KINDS) changes.push({ key: `${kind}:${id}`, deleted: true })
  }
  return changes
}

// ── What arrives ──────────────────────────────────────────────────────────────
// Another phone wrote it, maybe with another version of the app, so each value is checked.

const isText = (v: unknown): v is string => typeof v === 'string'
const isTextOrNone = (v: unknown) => v === undefined || isText(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObject = (v: unknown): v is ItemValue =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function isParticipant(value: unknown): value is ScheduledParticipant {
  if (!isObject(value)) return false
  const { name, startTime, endTime, date, durationMinutes } = value
  return [name, startTime, endTime, date].every(isText) && isNumber(durationMinutes)
}

function isStation(value: unknown): value is ScheduleStation {
  if (!isObject(value) || !isText(value.stationName) || !isText(value.stationConfigId)) return false
  return Array.isArray(value.participants) && value.participants.every(isParticipant)
}

function isListOf(groupId: string, id: string, value: unknown): value is Schedule {
  if (!isObject(value) || value.id !== id || value.groupId !== groupId) return false
  const { name, createdAt, date, stations } = value
  const optional = [
    value.customWhatsAppText,
    value.quote,
    value.quoteAuthor,
    value.parentScheduleId,
  ]
  if (![name, createdAt, date].every(isText) || !optional.every(isTextOrNone)) return false
  return Array.isArray(stations) && stations.every(isStation)
}

function readBirthdayValue({ day, month, year }: ItemValue): Birthday | null {
  if (!Number.isInteger(day) || !Number.isInteger(month)) return null
  if (year !== undefined && !Number.isInteger(year)) return null
  const [d, m] = [day as number, month as number]
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(m, year as number | undefined)) return null
  return { day: d, month: m, ...(year !== undefined && { year: year as number }) }
}

/** The value as this app writes it, `{}` for the default of its kind; null when it is broken or unknown. */
function readValue(groupId: string, key: string, value: unknown): ItemValue | null {
  if (!isObject(value)) return null
  const [kind, id] = splitKey(key)
  switch (kind) {
    case 'group':
      if (!isText(value.name) || !isText(value.createdAt)) return null
      return { name: value.name, createdAt: value.createdAt }
    case 'member':
      if (!isText(value.name) || !isNumber(value.place)) return null
      return { name: value.name, place: value.place }
    case 'role': {
      if (value.role !== 'commander') return {}
      const isRank =
        value.commanderRank === 'platoon-commander' || value.commanderRank === 'sergeant'
      return { role: 'commander', ...(isRank && { commanderRank: value.commanderRank }) }
    }
    case 'away':
      return value.availability === 'home' ? { availability: 'home' } : {}
    case 'birthday':
      return Object.keys(value).length === 0 ? {} : (readBirthdayValue(value) as ItemValue | null)
    case 'habits': {
      if (value.habits === undefined) return {}
      if (!Array.isArray(value.habits)) return null
      const habits = [...new Set(value.habits.filter(isText))]
      return habits.length > 0 ? { habits } : {}
    }
    case 'note':
      if (!isTextOrNone(value.note)) return null
      return value.note ? { note: value.note } : {}
    case 'list':
      if (!isListOf(groupId, id, value.list) || !isNumber(value.place)) return null
      return { list: value.list, place: value.place }
    case 'hours':
      return value.counted === false ? { counted: false } : {}
    default:
      return null
  }
}

function buildMember(id: string, items: Items, existing: Member | undefined): Member {
  const get = (kind: string) => items.get(`${kind}:${id}`) ?? {}
  const birthday = items.get(`birthday:${id}`) as Birthday | undefined
  const details = { ...(birthday && { birthday }), ...get('habits'), ...get('note') }
  const { commanderRank: _rank, details: _details, ...kept } = existing ?? ({ id } as Member)
  const { role = 'warrior', commanderRank } = get('role') as {
    role?: Member['role']
    commanderRank?: CommanderRank
  }
  return {
    ...kept,
    name: get('member').name as string,
    availability: items.has(`away:${id}`) ? 'home' : 'base',
    role,
    ...(commanderRank && { commanderRank }),
    ...(Object.keys(details).length > 0 && { details: details as MemberDetails }),
  }
}

/** The ids of one kind that has places, in their order; the id settles a tie the same way on every phone. */
function idsInOrder(kind: string, items: Items): string[] {
  return [...items]
    .flatMap(([key, value]) => {
      const [itemKind, id] = splitKey(key)
      return itemKind === kind ? [{ id, place: value.place as number }] : []
    })
    .sort((a, b) => a.place - b.place || (a.id < b.id ? -1 : 1))
    .map(({ id }) => id)
}

/**
 * The copy with what arrived put in, and the keys that really changed. Nothing goes unless the answer
 * says that it was deleted, and what isn't in the answer stays as it is.
 */
export function takeItems(
  copy: GroupCopy,
  groupId: string,
  received: ReceivedItem[],
): { copy: GroupCopy; changed: string[] } {
  const items = toItems(copy)
  const changed: string[] = []
  for (const { key, value, deleted } of received) {
    const next = deleted ? {} : readValue(groupId, key, value)
    if (!next || same(next, items.get(key) ?? {})) continue
    changed.push(key)
    if (Object.keys(next).length > 0) items.set(key, next)
    else items.delete(key)
  }
  if (changed.length === 0) return { copy, changed }

  const isAboutGroup = changed.some((key) => !/^(list|hours):/.test(key))
  const members = new Map(copy.group?.members.map((m) => [m.id, m]))
  const saved = items.get('group') as Pick<Group, 'name' | 'createdAt'> | undefined
  const group =
    isAboutGroup && saved
      ? {
          ...(copy.group ?? { id: groupId }),
          ...saved,
          members: idsInOrder('member', items).map((id) => buildMember(id, items, members.get(id))),
        }
      : copy.group
  const lists = idsInOrder('list', items).map((id) => items.get(`list:${id}`)!.list as Schedule)
  const places: Record<string, number> = {}
  for (const [key, { place }] of items) if (isNumber(place)) places[key] = place
  const uncounted = lists.filter((l) => items.has(`hours:${l.id}`)).map((l) => l.id)
  return { copy: { group, lists, places, uncounted }, changed }
}

/**
 * All the phone's lists with this group's as `lists` holds them, in the order of their places. The
 * lists of other groups keep their order, and a new list goes among them by its time.
 */
export function mergeLists(
  all: Schedule[],
  groupId: string,
  lists: Schedule[],
  places: Record<string, number>,
): Schedule[] {
  const placeOf = (l: Schedule) => places[`list:${l.id}`] ?? listTime(l)
  const isAfter = (a: Schedule, b: Schedule) =>
    placeOf(a) > placeOf(b) || (placeOf(a) === placeOf(b) && a.id > b.id)
  const here = new Set(all.map((l) => l.id))
  const kept = lists.filter((l) => here.has(l.id))
  const keptIds = new Set(kept.map((l) => l.id))
  const merged = all.flatMap((l) => {
    if (l.groupId !== groupId) return [l]
    return keptIds.has(l.id) ? [kept.shift()!] : []
  })
  for (const fresh of lists.filter((l) => !here.has(l.id))) {
    const next = merged.findIndex((l) => l.groupId === groupId && isAfter(l, fresh))
    let at = next < 0 ? merged.length : next
    while (
      at > 0 &&
      merged[at - 1].groupId !== groupId &&
      listTime(merged[at - 1]) > placeOf(fresh)
    )
      at--
    merged.splice(at, 0, fresh)
  }
  return merged
}
