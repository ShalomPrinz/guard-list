import type { Schedule } from '../../../shared/types'

/** What someone changes in a saved list: its guards, their hours and a text edited by hand. */
export type ListContent = Pick<Schedule, 'stations' | 'customWhatsAppText'>

/** Tells whether a list changed since a screen last looked at it. */
export const contentKey = ({ stations, customWhatsAppText }: ListContent): string =>
  JSON.stringify([stations, customWhatsAppText])
