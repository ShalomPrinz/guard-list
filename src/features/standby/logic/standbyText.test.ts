import { describe, it, expect } from 'vitest'
import { buildStandbyNote, formatStandbyText } from './standbyText'

describe('formatStandbyText', () => {
  it('bolds the title and numbers the names', () => {
    expect(formatStandbyText('כיתת כוננות', ['Alice', 'Bob'])).toBe(
      '*כיתת כוננות*\n\n1. Alice\n2. Bob',
    )
  })

  it('renders only the title block with no names', () => {
    expect(formatStandbyText('כיתת כוננות', [])).toBe('*כיתת כוננות*\n')
  })

  it('appends the note to the title line', () => {
    expect(formatStandbyText('T', ['A'], undefined, 'החל מהשעה 22:00')).toBe(
      '*T* - החל מהשעה 22:00\n\n1. A',
    )
  })

  it('quotes the free-text body before the commander line', () => {
    expect(formatStandbyText('T', ['A'], 'Cmd', undefined, 'body')).toBe(
      '*T*\n\n> body\n\nמפקד: Cmd\n\n1. A',
    )
  })

  it('adds the commander line with no warriors', () => {
    expect(formatStandbyText('T', [], 'Cmd')).toBe('*T*\n\nמפקד: Cmd\n')
  })

  it('skips an empty note, commander and body', () => {
    expect(formatStandbyText('T', ['A'], '', '', '')).toBe('*T*\n\n1. A')
  })
})

describe('buildStandbyNote', () => {
  it('gives a time note in time mode', () => {
    expect(buildStandbyNote(true, 'time', '22:00', 'ignored')).toEqual({
      timeNote: 'החל מהשעה 22:00',
      freetextBody: undefined,
    })
  })

  it('gives a free-text body in freetext mode', () => {
    expect(buildStandbyNote(true, 'freetext', '22:00', 'hello')).toEqual({
      timeNote: undefined,
      freetextBody: 'hello',
    })
  })

  it('gives nothing for empty free text', () => {
    expect(buildStandbyNote(true, 'freetext', '22:00', '')).toEqual({
      timeNote: undefined,
      freetextBody: undefined,
    })
  })

  it('gives nothing when the note is disabled', () => {
    expect(buildStandbyNote(false, 'time', '22:00', 'x')).toEqual({
      timeNote: undefined,
      freetextBody: undefined,
    })
    expect(buildStandbyNote(false, 'freetext', '22:00', 'x')).toEqual({
      timeNote: undefined,
      freetextBody: undefined,
    })
  })
})
