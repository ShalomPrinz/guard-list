export function formatStandbyText(
  title: string,
  selectedNames: string[],
  commanderName?: string,
  note?: string,
  freetextBody?: string,
): string {
  const boldTitle = `*${title}*`
  const titleLine = note ? `${boldTitle} - ${note}` : boldTitle
  const parts: string[] = [titleLine, '']
  if (freetextBody) {
    parts.push(`> ${freetextBody}`, '')
  }
  if (commanderName) {
    parts.push(`מפקד: ${commanderName}`, '')
  }
  parts.push(...selectedNames.map((name, i) => `${i + 1}. ${name}`))
  return parts.join('\n')
}

export type NoteMode = 'time' | 'freetext'

/** Splits the note settings into the title suffix (time mode) and the quoted body (free text). */
export function buildStandbyNote(
  enabled: boolean,
  mode: NoteMode,
  time: string,
  text: string,
): { timeNote: string | undefined; freetextBody: string | undefined } {
  const timeNote = enabled && mode === 'time' ? `החל מהשעה ${time}` : undefined
  const freetextBody = enabled && mode === 'freetext' && text ? text : undefined
  return { timeNote, freetextBody }
}
