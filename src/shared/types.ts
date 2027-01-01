// ─── Group ───────────────────────────────────────────────────────────────────

export type CommanderRank = 'platoon-commander' | 'sergeant'

/** A day in the year; many people are saved without the year. */
export interface Birthday {
  day: number // 1-31
  month: number // 1-12
  year?: number
}

/** What the group's manager writes about a person; shown in the group only, never in a list's text. */
export interface MemberDetails {
  birthday?: Birthday
  habits?: string[] // free text, one habit each, no duplicates
  note?: string
}

export interface Member {
  id: string
  name: string
  availability: 'base' | 'home'
  role?: 'commander' | 'warrior' // optional — storage helper defaults to 'warrior' on read
  commanderRank?: CommanderRank // only on a commander; absent means 'sergeant'
  details?: MemberDetails // absent when nothing is filled in, never an empty object
}

/** Which commanders guard in a round. */
export interface CommanderChoice {
  commandersOut?: CommanderRank[] // the ranks that don't guard; absent means the default ones
  commanderGuards?: Record<string, boolean> // by member id, over the rank's choice
}

export interface Group {
  id: string
  name: string
  members: Member[]
  createdAt: string // ISO date
  shared?: true // only in a backup and a copy restored from it: the group is shared, and a link connects it again
}

// ─── Birthday message ─────────────────────────────────────────────────────────

/** One sentence of a birthday message: a ready wording by its number, or the text typed over it. */
export interface MessageLine {
  id: string
  kind: 'opening' | 'habit' | 'general' | 'closing'
  habit?: string // what a 'habit' line is about
  wording: number // index in the kind's ready wordings
  own?: string // typed by hand, kept while a ready wording shows
  showsOwn?: boolean
}

/** A birthday message as someone changed it; one never changed is not saved. */
export interface BirthdayMessage {
  lines: MessageLine[]
  year?: number // of the birthday it is for; absent when the date isn't known
  removed?: (string | number)[] // habits and general wordings taken out, offered again last
}

// ─── Birthday notifications ───────────────────────────────────────────────────

/** This phone's birthday notifications. Absent when off, unless the server may still hold the phone. */
export interface BirthdayPush {
  on: boolean // false: switched off, and the server hasn't confirmed forgetting `endpoint` yet
  endpoint: string // of the subscription the server was sent
  sent?: string // the birthdays it was sent, as JSON
  sentAt?: number
}

// ─── Station Config ───────────────────────────────────────────────────────────

export interface StationConfig {
  id: string
  name: string
  type: 'time-based'
}

// ─── Schedule ─────────────────────────────────────────────────────────────────

export interface ScheduledParticipant {
  name: string
  startTime: string // "HH:MM"
  endTime: string // "HH:MM"
  date: string // YYYY-MM-DD
  durationMinutes: number
}

export interface ScheduleStation {
  stationConfigId: string
  stationName: string
  stationType: 'time-based'
  participants: ScheduledParticipant[]
}

export interface Schedule extends CommanderChoice {
  id: string
  name: string
  groupId: string
  createdAt: string // ISO datetime
  date: string // YYYY-MM-DD
  parentScheduleId?: string
  createdFromShortList?: boolean // true if generated via short-list wizard
  stations: ScheduleStation[]
  unevenDistributionMode: 'equal-duration' | 'equal-endtime'
  roundLimit?: RoundLimit // set when not everyone at base guarded, so editing the round reopens it
  timeConfig?: TimeConfig // set when the list ends at an exact hour, so editing it keeps its shifts
  quote?: string
  quoteAuthor?: string
  customWhatsAppText?: string
}

// ─── Citations ────────────────────────────────────────────────────────────────

export interface Citation {
  id: string
  text: string
  author: string // stored as formatted string, e.g. "י. ישראלי"
  usedInListIds: string[] // schedule ids where this citation was used
  createdByUsername?: string // undefined = legacy, treated as owned by current user
}

export interface GuestCitationSubmission {
  id: string
  text: string
  author: string
  submittedAt: number // ms timestamp
}

// ─── Citation Sharing ─────────────────────────────────────────────────────────

export interface SharingGroup {
  groupId: string
  members: string[] // all current member usernames including self
  joinedAt: number
}

/** A citation as a shared collection's server holds it. */
export interface SharedCitation {
  id: string
  text: string
  author: string
  createdByUsername: string
}

/** The shared citation collection this phone is in. The token opens it, so it never leaves the phone except in the join link. */
export interface SharedCollection {
  token: string
  members: string[] // usernames in join order, including self
  syncedAt: number | null // last answer from the server; null = none yet
  groupId?: string // the old sharing group it was moved from
}

// ─── Shared Group ─────────────────────────────────────────────────────────────

/** A change of one item (docs/SHARED-GROUPS.md) that the server hasn't confirmed yet. */
export interface PendingChange {
  at: number // when it was made, by this phone's clock
  deleted?: true
}

/** What this phone keeps about a group it shares; the group and its lists stay in their usual keys. */
export interface GroupShare {
  shareId: string
  joined: boolean // came by a link, so nothing of the group is ever backed up from this phone
  rev: number // the server's revision this phone has; the next answer starts after it
  people: string[] // usernames in join order, including self
  pending: Record<string, PendingChange> // by item key
  places: Record<string, number> // by item key: the order of the members and of the lists
  uncounted: string[] // ids of the lists whose hours a statistics reset cleared
  invite?: string // the link already made, until someone uses it
  creating?: true // the server hasn't confirmed the new shared group yet
  out?: true // the server doesn't know this phone; what is here stays as a private copy
  left?: true // the group was deleted here; kept so that its lists are still never backed up
  // With `left`, until the server was told: the copy that the marks in `pending` are sent from
  leaving?: { group: Group | null; lists: Schedule[] }
}

// ─── Error Reporting ──────────────────────────────────────────────────────────

export interface AppErrorReport {
  message: string
  stack: string
  componentStack: string
  url: string
  timestamp: string // ISO string
}

// ─── Statistics ───────────────────────────────────────────────────────────────

export interface ShiftRecord {
  scheduleId: string
  scheduleName: string
  stationName: string
  date: string
  startTime: string
  endTime: string
  durationMinutes: number
}

export interface ParticipantStats {
  totalShifts: number
  totalMinutes: number
  history: ShiftRecord[]
}

export interface Statistics {
  participants: Record<string, ParticipantStats>
}

// ─── Short-List Wizard Session ────────────────────────────────────────────

export interface ShortListWizardSession {
  groupId: string
  stations: StationConfig[]
  /** Everyone who may be drawn, in the order drawn; the first ones are the names on screen. */
  drawOrder: string[]
  numberOfWarriors: number // per station, as asked for; there may be fewer to draw
  startHour: number
  startMinute: number
  minutesPerWarrior: number
  name?: string
  /** The saved list this session edits; creating again overwrites it. */
  createdScheduleId?: string
}

// ─── Wizard Session ───────────────────────────────────────────────────────────

export type RoundingAlgorithm = 'round-up-10' | 'round-up-5' | 'round-nearest'
export type UnevenMode = 'equal-duration' | 'equal-endtime'
export type ContinueEndTimeMode = 'planned' | 'actual'
export type TimeInputMode = 'end-time' | 'fixed-duration'

/** Stops a round before everyone at base has guarded: at an exact hour, or after a number of warriors. */
export interface RoundLimit {
  by: 'hour' | 'count'
  stopTime?: string // "HH:MM" — the hour with a fixed duration; an end time is already one
  warriorCount?: number
}

export interface TimeConfig extends CommanderChoice {
  startTime: string // "HH:MM"
  endTime?: string // "HH:MM" — optional
  fixedDurationMinutes?: number
  roundingAlgorithm: RoundingAlgorithm
  unevenMode: UnevenMode
  timeInputMode?: TimeInputMode
  limit?: RoundLimit // absent means everyone at base guards
}

export interface WizardParticipant {
  name: string
}

export interface WizardStation {
  config: StationConfig
  participants: WizardParticipant[] // ordered list; empty until Step 3
  startTime: string // "HH:MM" — set by Step1 (default) or ContinueRound (per-station actual end)
  startDate: string // "YYYY-MM-DD" — updated by Step2 when user changes the global start time
  roundingAlgorithm?: RoundingAlgorithm // per-station override; absent means use global default
  endTime?: string // "HH:MM" — the station's own end, set in its timing modal
  savedShifts?: number[] // minutes per shift of a reopened list, where the round's times alone would change them
}

export interface WizardSession {
  mode: 'new' | 'continue'
  groupId: string
  groupName: string
  stations: WizardStation[]
  timeConfig: TimeConfig
  parentScheduleId?: string
  continueEndTimeMode?: ContinueEndTimeMode
  scheduleName: string
  date: string // YYYY-MM-DD
  /** Set after first "Create Schedule" — subsequent saves overwrite this schedule id. */
  createdScheduleId?: string
  quote?: string
  quoteAuthor?: string
  quoteMemberId?: string // warrior linked to the manual quote's author; '' = none
  citationMode?: 'random' | 'collection' | 'manual'
  citationId?: string // ID of the DB citation selected (random or collection modes)
  autoFormatAuthor?: boolean // default true — auto-format author name on blur in manual mode
  saveToCollection?: boolean // default true — save manual citation to collection on create
  stationDurationModes?: Record<string, 'endingHour' | 'constantDuration'> // per-station mode; defaults to 'endingHour'
  stationConstantDurations?: Record<string, number> // minutes per warrior for stations in 'constantDuration' mode
}
