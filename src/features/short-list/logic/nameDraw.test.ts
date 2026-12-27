import { describe, expect, it } from 'vitest'
import type { Group, Schedule, ShortListWizardSession } from '../../../shared/types'
import {
  drawFrom,
  drawnNames,
  formatDrawForWhatsApp,
  maxWarriors,
  newDraw,
  sessionFromSchedule,
  warriorCount,
} from './nameDraw'

const base = ['אבי', 'בני', 'גדי', 'דני', 'הדס']

function makeGroup(id = 'g1', names = base, home: string[] = ['ורד']): Group {
  return {
    id,
    name: id,
    createdAt: '',
    members: [
      ...names.map((name, i) => ({
        id: name,
        name,
        availability: 'base' as const,
        role: i === 0 ? ('commander' as const) : ('warrior' as const),
      })),
      ...home.map((name) => ({ id: name, name, availability: 'home' as const })),
    ],
  }
}

function makeSession(extra: Partial<ShortListWizardSession> = {}): ShortListWizardSession {
  return { ...newDraw(makeGroup()), drawOrder: base, ...extra }
}

const twoPosts = [
  { id: 'a', name: 'ש.ג', type: 'time-based' as const },
  { id: 'b', name: 'סיור', type: 'time-based' as const },
]

const shift = (name: string) => ({
  name,
  startTime: '08:05',
  endTime: '08:50',
  date: '2026-01-15',
  durationMinutes: 45,
})
const saved: Schedule = {
  id: 's1',
  name: 'בוקר',
  groupId: 'g1',
  createdAt: '',
  date: '2026-01-15',
  createdFromShortList: true,
  stations: [
    {
      stationConfigId: 'a',
      stationName: 'ש.ג',
      stationType: 'time-based',
      participants: [shift('גדי'), shift('ורד')],
    },
    {
      stationConfigId: 'b',
      stationName: 'סיור',
      stationType: 'time-based',
      participants: [shift('אבי'), shift('הדס')],
    },
  ],
  unevenDistributionMode: 'equal-duration',
}

describe('newDraw', () => {
  it('orders everyone at base, commanders included, and shows one', () => {
    const session = newDraw(makeGroup())
    expect([...session.drawOrder].sort()).toEqual(base)
    expect(drawnNames(session)).toEqual([[session.drawOrder[0]]])
    expect(session.stations).toHaveLength(1)
    expect(session.stations[0].name).toBe('')
  })
})

describe('the number of warriors', () => {
  it('adds and drops at the end, so those already drawn stay', () => {
    expect(drawnNames(makeSession({ numberOfWarriors: 3 }))).toEqual([['אבי', 'בני', 'גדי']])
    expect(drawnNames(makeSession({ numberOfWarriors: 2 }))).toEqual([['אבי', 'בני']])
  })

  it('stops at those there are', () => {
    const session = makeSession({ numberOfWarriors: 9 })
    expect(warriorCount(session)).toBe(5)
    expect(drawnNames(session)).toEqual([base])
  })

  it('is nobody when everyone is home', () => {
    const session = newDraw(makeGroup('g1', [], ['אבי']))
    expect(maxWarriors(session)).toBe(0)
    expect(drawnNames(session)).toEqual([[]])
  })
})

describe('drawFrom', () => {
  it('draws again within the same list, keeping its settings', () => {
    const session = makeSession({ numberOfWarriors: 2, createdScheduleId: 's1' })
    const again = drawFrom(session, makeGroup('g1', ['אבי', 'בני']))
    expect([...again.drawOrder].sort()).toEqual(['אבי', 'בני'])
    expect(again).toMatchObject({ numberOfWarriors: 2, createdScheduleId: 's1' })
  })

  it('draws from another group into another list', () => {
    const again = drawFrom(makeSession({ createdScheduleId: 's1' }), makeGroup('g2', ['טל']))
    expect(again).toMatchObject({ groupId: 'g2', drawOrder: ['טל'] })
    expect(again.createdScheduleId).toBeUndefined()
  })

  it('reorders the same names when the group is gone', () => {
    const again = drawFrom(makeSession(), undefined)
    expect([...again.drawOrder].sort()).toEqual(base)
    expect(again.groupId).toBe('g1')
  })
})

describe('sessionFromSchedule', () => {
  it('reopens every station with its own people, even one who is home by now', () => {
    const session = sessionFromSchedule(saved, makeGroup())!
    expect(drawnNames(session)).toEqual([
      ['גדי', 'ורד'],
      ['אבי', 'הדס'],
    ])
    expect(session).toMatchObject({
      startHour: 8,
      startMinute: 5,
      minutesPerWarrior: 45,
      numberOfWarriors: 2,
      name: 'בוקר',
      createdScheduleId: 's1',
    })
    // The rest of the group waits after them
    expect([...session.drawOrder.slice(4)].sort()).toEqual(['בני', 'דני'])
  })

  it('reopens a list whose group was deleted', () => {
    const session = sessionFromSchedule(saved, undefined)!
    expect(session.drawOrder).toEqual(['גדי', 'אבי', 'ורד', 'הדס'])
  })

  it('is null for a list of the full wizard', () => {
    expect(sessionFromSchedule({ ...saved, createdFromShortList: undefined }, undefined)).toBeNull()
  })
})

describe('formatDrawForWhatsApp', () => {
  it('is the post and the names, with no list name and no hours', () => {
    const [station] = makeSession().stations
    const session = makeSession({ numberOfWarriors: 2, stations: [{ ...station, name: ' ש.ג ' }] })
    expect(formatDrawForWhatsApp(session)).toBe('📍 ש.ג\nאבי\nבני')
  })

  it('is only the names when the post has no name', () => {
    expect(formatDrawForWhatsApp(makeSession({ numberOfWarriors: 2 }))).toBe('אבי\nבני')
  })

  it('separates the stations of a list saved with several', () => {
    const session = makeSession({ numberOfWarriors: 2, stations: twoPosts })
    expect(formatDrawForWhatsApp(session)).toBe('📍 ש.ג\nאבי\nגדי\n\n📍 סיור\nבני\nדני')
  })
})
