import { useState } from 'react'
import type { BirthdayMessage, Group, Member } from '../../../shared/types'
import { useStoredValue } from '../../../shared/store/useStoredValue'
import {
  addLine,
  changedMessage,
  editLine,
  lineText,
  messageText,
  readyMessage,
  removeLine,
  switchWording,
} from '../logic/birthdayMessage'
import {
  BIRTHDAY_MESSAGES_KEY,
  deleteBirthdayMessage,
  parseBirthdayMessages,
  saveBirthdayMessage,
} from '../storage/birthdayMessages'

/** One member's message and what changes it; every change is saved at once, typing included. */
export function useBirthdayMessage(group: Group, member: Member) {
  const saved = useStoredValue(BIRTHDAY_MESSAGES_KEY, parseBirthdayMessages)[member.id]
  const [editingId, setEditingId] = useState<string | null>(null)
  const today = new Date()

  const changed = changedMessage(saved, member, today)
  const current = changed ?? readyMessage(member, today)
  // A sentence whose text was all deleted stays only while it is open
  const message: BirthdayMessage = {
    ...current,
    lines: current.lines.filter(
      (l) => l.id === editingId || lineText(l, member, group, today).trim(),
    ),
  }
  const save = (next: BirthdayMessage) => saveBirthdayMessage(member.id, next)
  const longer = addLine(message, member, crypto.randomUUID())

  /** Leaves the open sentence, for another or for none; one left with no text is taken out. */
  function moveEditTo(id: string | null) {
    const open = message.lines.find((l) => l.id === editingId)
    if (open && !lineText(open, member, group, today).trim()) save(removeLine(message, open.id))
    setEditingId(id)
  }

  return {
    lines: message.lines.map((l) => ({ id: l.id, text: lineText(l, member, group, today) })),
    text: messageText(message, member, group, today),
    changed: !!changed,
    editingId,
    startEdit: (id: string) => moveEditTo(id),
    finishEdit: () => moveEditTo(null),
    edit: (id: string, text: string) => save(editLine(message, id, text)),
    switchLine: (id: string) => save(switchWording(message, id)),
    remove: (id: string) => save(removeLine(message, id)),
    /** Missing once every habit and ready sentence is in. */
    add: longer && (() => save(longer)),
    reset: () => {
      setEditingId(null)
      deleteBirthdayMessage(member.id)
    },
  }
}
