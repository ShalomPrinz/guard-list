import { useState } from 'react'
import { type NoteMode, buildStandbyNote } from '../logic/standbyText'

/** Session-only note settings and the note parts they produce. */
export function useStandbyNote() {
  const [noteEnabled, setNoteEnabled] = useState(true)
  const [noteMode, setNoteMode] = useState<NoteMode>('time')
  const [noteTime, setNoteTime] = useState('22:00')
  const [noteText, setNoteText] = useState('')

  return {
    noteEnabled,
    setNoteEnabled,
    noteMode,
    setNoteMode,
    noteTime,
    setNoteTime,
    noteText,
    setNoteText,
    ...buildStandbyNote(noteEnabled, noteMode, noteTime, noteText),
  }
}
