import {
  ALL_HOME_ERROR,
  buildShortListSession,
  buildStationConfigs,
  buildWizardSession,
  buildWizardStations,
  countBaseMembers,
  customStartTime,
  groupAvailabilityError,
  defaultStationForm,
  initialStationCount,
  initialStationForms,
  parseCustomCount,
  resizeStationForms,
  stationFormName,
  validateStep1,
  type NewStationTime,
  type StationForm,
} from './stationForms'
import type {
  Group,
  Schedule,
  ShortListWizardSession,
  StationConfig,
  TimeConfig,
  WizardSession,
  WizardStation,
} from '../../../shared/types'

const DEFAULT_TC: TimeConfig = {
  startTime: '20:00',
  roundingAlgorithm: 'round-up-10',
  unevenMode: 'equal-duration',
}

function makeGroup(id: string, availabilities: Array<'base' | 'home'>): Group {
  return {
    id,
    name: `Group ${id}`,
    members: availabilities.map((availability, i) => ({
      id: `m${i}`,
      name: `M${i}`,
      availability,
    })),
    createdAt: '2024-01-01',
  }
}

function makeWizardStation(id: string, name: string, startTime = '18:00'): WizardStation {
  return {
    config: { id, name, type: 'time-based' },
    participants: [],
    startTime,
    startDate: '2024-03-01',
  }
}

function makeSession(overrides: Partial<WizardSession> = {}): WizardSession {
  return {
    mode: 'new',
    groupId: 'g1',
    groupName: 'Group g1',
    stations: [],
    timeConfig: { ...DEFAULT_TC, startTime: '21:00' },
    scheduleName: 'My round',
    date: '2024-03-01',
    ...overrides,
  }
}

function makeShortList(overrides: Partial<ShortListWizardSession> = {}): ShortListWizardSession {
  return {
    groupId: 'g1',
    stations: [],
    startHour: 9,
    startMinute: 30,
    minutesPerWarrior: 45,
    numberOfWarriors: 3,
    name: 'Short',
    ...overrides,
  }
}

const parentSchedule: Schedule = {
  id: 'p1',
  name: 'Prev',
  groupId: 'g1',
  createdAt: '2024-03-01T00:00:00Z',
  date: '2024-03-01',
  unevenDistributionMode: 'equal-duration',
  stations: [
    {
      stationConfigId: 'a',
      stationName: 'A',
      stationType: 'time-based',
      participants: [
        {
          name: 'x',
          startTime: '20:00',
          endTime: '22:00',
          date: '2024-03-01',
          durationMinutes: 120,
        },
        {
          name: 'y',
          startTime: '23:00',
          endTime: '01:00',
          date: '2024-03-01',
          durationMinutes: 120,
        },
      ],
    },
    { stationConfigId: 'b', stationName: 'B', stationType: 'time-based', participants: [] },
  ],
}

const saved: StationConfig[] = [
  { id: 's0', name: 'Gate', type: 'time-based' },
  { id: 's1', name: 'Roof', type: 'time-based' },
]

describe('defaultStationForm', () => {
  it('uses the saved config when given', () => {
    expect(defaultStationForm(0, saved[0])).toEqual({ id: 's0', name: 'Gate' })
  })

  it('falls back to a fresh id and a numbered name', () => {
    const form = defaultStationForm(2)
    expect(form.name).toBe('עמדה 3')
    expect(form.id).toMatch(/[0-9a-f-]{36}/)
    expect(defaultStationForm(2).id).not.toBe(form.id)
  })
})

describe('countBaseMembers', () => {
  it('counts only members on base', () => {
    expect(countBaseMembers(makeGroup('g', ['base', 'home', 'base']))).toBe(2)
    expect(countBaseMembers(makeGroup('g', []))).toBe(0)
  })
})

describe('groupAvailabilityError', () => {
  it('blocks a group whose members are all home or empty', () => {
    expect(groupAvailabilityError(makeGroup('g', ['home', 'home']))).toBe(ALL_HOME_ERROR)
    expect(groupAvailabilityError(makeGroup('g', []))).toBe(ALL_HOME_ERROR)
  })
  it('allows a group with a base member or a missing group', () => {
    expect(groupAvailabilityError(makeGroup('g', ['home', 'base']))).toBeNull()
    expect(groupAvailabilityError(undefined)).toBeNull()
  })
})

describe('initialStationCount', () => {
  it('prefers the session count, then the saved count, then one', () => {
    expect(initialStationCount(3, 5)).toBe(3)
    expect(initialStationCount(0, 5)).toBe(5)
    expect(initialStationCount(undefined, 2)).toBe(2)
    expect(initialStationCount(undefined, 0)).toBe(1)
  })
})

describe('initialStationForms', () => {
  it('takes the short-list session stations on the short-list path', () => {
    const sl = makeShortList({ stations: [{ id: 'q', name: 'Q', type: 'time-based' }] })
    const session = makeSession({ stations: [makeWizardStation('w', 'W')] })
    expect(initialStationForms(true, sl, session, 1, saved)).toEqual([{ id: 'q', name: 'Q' }])
  })

  it('takes the wizard session stations on the wizard path', () => {
    const sl = makeShortList({ stations: [{ id: 'q', name: 'Q', type: 'time-based' }] })
    const session = makeSession({ stations: [makeWizardStation('w', 'W')] })
    expect(initialStationForms(false, sl, session, 1, saved)).toEqual([{ id: 'w', name: 'W' }])
  })

  it('builds defaults from saved configs when the active session has no stations', () => {
    const session = makeSession({ stations: [makeWizardStation('w', 'W')] })
    const forms = initialStationForms(true, null, session, 3, saved)
    expect(forms.slice(0, 2)).toEqual([
      { id: 's0', name: 'Gate' },
      { id: 's1', name: 'Roof' },
    ])
    expect(forms[2].name).toBe('עמדה 3')
    expect(initialStationForms(false, null, null, 1, [])).toHaveLength(1)
  })
})

describe('resizeStationForms', () => {
  const prev: StationForm[] = [
    { id: '1', name: 'One' },
    { id: '2', name: 'Two' },
  ]

  it('returns the same array when the count is unchanged', () => {
    expect(resizeStationForms(prev, 2, saved)).toBe(prev)
  })

  it('trims to a smaller count', () => {
    expect(resizeStationForms(prev, 1, saved)).toEqual([{ id: '1', name: 'One' }])
  })

  it('extends from the saved configs at the new indexes', () => {
    const next = resizeStationForms([prev[0]], 3, saved)
    expect(next[0]).toBe(prev[0])
    expect(next[1]).toEqual({ id: 's1', name: 'Roof' })
    expect(next[2].name).toBe('עמדה 3')
  })
})

describe('parseCustomCount', () => {
  it('keeps non-numeric input as typed with no count', () => {
    expect(parseCustomCount('')).toEqual({ customStr: '', count: null })
    expect(parseCustomCount('abc')).toEqual({ customStr: 'abc', count: null })
  })

  it('clamps numbers to 1–10', () => {
    expect(parseCustomCount('7')).toEqual({ customStr: '7', count: 7 })
    expect(parseCustomCount('42')).toEqual({ customStr: '10', count: 10 })
    expect(parseCustomCount('0')).toEqual({ customStr: '1', count: 1 })
    expect(parseCustomCount('-3')).toEqual({ customStr: '1', count: 1 })
  })
})

describe('customStartTime', () => {
  it('uses the custom selection, else the session start, else 20:00', () => {
    expect(customStartTime({ type: 'custom', time: '07:15' }, '21:00')).toBe('07:15')
    expect(customStartTime(undefined, '21:00')).toBe('21:00')
    expect(customStartTime({ type: 'inherit', stationConfigId: 'a' }, '21:00')).toBe('21:00')
    expect(customStartTime(undefined)).toBe('20:00')
  })
})

describe('stationFormName and buildStationConfigs', () => {
  it('trims names and numbers blank ones by position', () => {
    const forms: StationForm[] = [
      { id: '1', name: '  Gate ' },
      { id: '2', name: '   ' },
    ]
    expect(stationFormName(forms, forms[1])).toBe('עמדה 2')
    expect(buildStationConfigs(forms)).toEqual([
      { id: '1', name: 'Gate', type: 'time-based' },
      { id: '2', name: 'עמדה 2', type: 'time-based' },
    ])
  })
})

describe('validateStep1', () => {
  const groups = [makeGroup('g1', ['base', 'home']), makeGroup('g2', ['home'])]
  const forms: StationForm[] = [
    { id: 'old', name: 'Old' },
    { id: 'new', name: 'New' },
  ]
  const ids = new Set(['old'])

  function validate(
    groupId: string,
    times: Record<string, NewStationTime> = {},
    isContinueMode = false,
  ) {
    return validateStep1(groups, groupId, isContinueMode, forms, ids, times)
  }

  it('requires a group', () => {
    expect(validate('')).toEqual({ ok: false, error: 'יש לבחור קבוצה' })
  })

  it('rejects an unknown group', () => {
    expect(validate('nope')).toEqual({ ok: false, error: 'קבוצה לא נמצאה' })
  })

  it('rejects a group with nobody on base', () => {
    expect(validate('g2')).toEqual({
      ok: false,
      error: 'כל חברי הקבוצה מסומנים כ"בית". יש לסמן לפחות חבר אחד כ"בסיס".',
    })
  })

  it('returns the group when valid', () => {
    expect(validate('g1')).toEqual({ ok: true, group: groups[0] })
  })

  it('ignores new-station selections outside continue mode', () => {
    expect(validate('g1', { new: { type: 'custom', time: '' } }).ok).toBe(true)
  })

  it('in continue mode, rejects a new station with an empty custom time', () => {
    expect(validate('g1', { new: { type: 'custom', time: '' } }, true)).toEqual({
      ok: false,
      error: 'יש להזין שעת התחלה לעמדה החדשה',
    })
  })

  it('in continue mode, rejects a new station inheriting from no station', () => {
    expect(validate('g1', { new: { type: 'inherit', stationConfigId: '' } }, true)).toEqual({
      ok: false,
      error: 'יש לבחור עמדה קיימת',
    })
  })

  it('in continue mode, accepts unset or complete selections and skips existing stations', () => {
    expect(validate('g1', {}, true).ok).toBe(true)
    expect(validate('g1', { new: { type: 'custom', time: '10:00' } }, true).ok).toBe(true)
    expect(validate('g1', { new: { type: 'inherit', stationConfigId: 'a' } }, true).ok).toBe(true)
    expect(validate('g1', { old: { type: 'custom', time: '' } }, true).ok).toBe(true)
  })
})

describe('buildShortListSession', () => {
  const stations: StationConfig[] = [{ id: 'q', name: 'Q', type: 'time-based' }]

  it('seeds defaults with no previous session', () => {
    expect(buildShortListSession('g1', [], null)).toEqual({
      groupId: 'g1',
      stations: [],
      startHour: 14,
      startMinute: 0,
      minutesPerWarrior: 60,
      numberOfWarriors: 1,
      name: 'רשימת שמירה',
    })
  })

  it('keeps the saved list being edited, but not into another group', () => {
    const prev = { ...makeShortList(), groupId: 'g1', createdScheduleId: 's1' }
    expect(buildShortListSession('g1', stations, prev).createdScheduleId).toBe('s1')
    expect(buildShortListSession('g2', stations, prev)).not.toHaveProperty('createdScheduleId')
  })

  it('keeps the previous session settings', () => {
    expect(buildShortListSession('g2', stations, makeShortList())).toEqual({
      groupId: 'g2',
      stations,
      startHour: 9,
      startMinute: 30,
      minutesPerWarrior: 45,
      numberOfWarriors: 3,
      name: 'Short',
    })
  })
})

describe('buildWizardStations', () => {
  const forms: StationForm[] = [
    { id: 'old', name: 'Old ' },
    { id: 'n1', name: '' },
  ]

  it('uses the session defaults for a new schedule', () => {
    const stations = buildWizardStations(
      forms,
      makeSession(),
      {},
      undefined,
      DEFAULT_TC,
      '2024-05-05',
    )
    expect(stations).toEqual([
      {
        config: { id: 'old', name: 'Old', type: 'time-based' },
        participants: [],
        startTime: '21:00',
        startDate: '2024-03-01',
      },
      {
        config: { id: 'n1', name: 'עמדה 2', type: 'time-based' },
        participants: [],
        startTime: '21:00',
        startDate: '2024-03-01',
      },
    ])
  })

  it('uses the default time config and today with no session', () => {
    const [st] = buildWizardStations(forms, null, {}, undefined, DEFAULT_TC, '2024-05-05')
    expect(st.startTime).toBe('20:00')
    expect(st.startDate).toBe('2024-05-05')
  })

  it('ignores session stations with the same id outside continue mode', () => {
    const session = makeSession({ stations: [makeWizardStation('old', 'Old', '06:00')] })
    const [st] = buildWizardStations(forms, session, {}, undefined, DEFAULT_TC, '2024-05-05')
    expect(st.startTime).toBe('21:00')
  })

  describe('in continue mode', () => {
    const session = makeSession({
      mode: 'continue',
      parentScheduleId: 'p1',
      stations: [{ ...makeWizardStation('old', 'Old', '06:00'), startDate: '2024-03-02' }],
    })

    function startOf(times: Record<string, NewStationTime>, parent?: Schedule) {
      const [existing, added] = buildWizardStations(
        forms,
        session,
        times,
        parent,
        DEFAULT_TC,
        '2024-05-05',
      )
      expect(existing.startTime).toBe('06:00')
      expect(existing.startDate).toBe('2024-03-02')
      return { startTime: added.startTime, startDate: added.startDate }
    }

    it('keeps an existing station and gives a new one the session start by default', () => {
      expect(startOf({})).toEqual({ startTime: '21:00', startDate: '2024-03-01' })
    })

    it('uses a custom time, falling back to the session start when blank', () => {
      expect(startOf({ n1: { type: 'custom', time: '22:30' } })).toEqual({
        startTime: '22:30',
        startDate: '2024-03-01',
      })
      expect(startOf({ n1: { type: 'custom', time: '' } }).startTime).toBe('21:00')
    })

    it('puts a custom time earlier than the round start on the next day', () => {
      expect(startOf({ n1: { type: 'custom', time: '05:30' } })).toEqual({
        startTime: '05:30',
        startDate: '2024-03-02',
      })
    })

    it("inherits the chosen previous station's last end time and date", () => {
      expect(startOf({ n1: { type: 'inherit', stationConfigId: 'a' } }, parentSchedule)).toEqual({
        startTime: '01:00',
        startDate: '2024-03-02',
      })
    })

    it('falls back to the session start when the inherited station has no participants', () => {
      expect(startOf({ n1: { type: 'inherit', stationConfigId: 'b' } }, parentSchedule)).toEqual({
        startTime: '21:00',
        startDate: '2024-03-01',
      })
      expect(
        startOf({ n1: { type: 'inherit', stationConfigId: 'zzz' } }, parentSchedule).startTime,
      ).toBe('21:00')
    })

    it('falls back to the session start when there is no parent schedule', () => {
      expect(startOf({ n1: { type: 'inherit', stationConfigId: 'a' } })).toEqual({
        startTime: '21:00',
        startDate: '2024-03-01',
      })
    })
  })
})

describe('buildWizardSession', () => {
  const group = makeGroup('g1', ['base'])
  const other = makeGroup('g2', ['base'])
  const stations = [makeWizardStation('s', 'S')]

  it('starts fresh with no session', () => {
    const result = buildWizardSession(null, group, stations, DEFAULT_TC, '2024-05-05')
    expect(result).toEqual({
      mode: 'new',
      groupId: 'g1',
      groupName: 'Group g1',
      stations,
      timeConfig: DEFAULT_TC,
      scheduleName: '',
      date: '2024-05-05',
    })
    expect(result.timeConfig).not.toBe(DEFAULT_TC)
  })

  it('keeps time config, name and date for the same group', () => {
    const session = makeSession()
    const result = buildWizardSession(session, group, stations, DEFAULT_TC, '2024-05-05')
    expect(result.timeConfig).toBe(session.timeConfig)
    expect(result.scheduleName).toBe('My round')
    expect(result.date).toBe('2024-03-01')
    expect('parentScheduleId' in result).toBe(false)
    expect('continueEndTimeMode' in result).toBe(false)
  })

  it('resets time config, name and date when the group changed', () => {
    const result = buildWizardSession(makeSession(), other, stations, DEFAULT_TC, '2024-05-05')
    expect(result.timeConfig).toEqual(DEFAULT_TC)
    expect(result.scheduleName).toBe('')
    expect(result.date).toBe('2024-05-05')
    expect(result.groupName).toBe('Group g2')
  })

  it('carries continue-mode fields', () => {
    const session = makeSession({
      mode: 'continue',
      parentScheduleId: 'p1',
      continueEndTimeMode: 'actual',
    })
    const result = buildWizardSession(session, group, stations, DEFAULT_TC, '2024-05-05')
    expect(result.mode).toBe('continue')
    expect(result.parentScheduleId).toBe('p1')
    expect(result.continueEndTimeMode).toBe('actual')
  })
})
