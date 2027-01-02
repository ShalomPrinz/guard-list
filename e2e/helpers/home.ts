import type { Page, Request } from '@playwright/test'
import { expect } from '../fixtures'
import type { Schedule } from '../../src/shared/types'

/** Waits for the startup cloud sync to finish, so KV seeded afterwards can't race it. */
export async function waitForStartupSync(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => localStorage.getItem('synced'))).toBe('1')
}

/** The backup keys that a call to the server writes. */
export function backedUpKeys(request: Request): string[] {
  const body = request.postDataJSON() as { action?: string; set?: object } | null
  return body?.action === 'batch' ? Object.keys(body.set ?? {}) : []
}

/** A saved schedule created on 2026-01-{day} at 20:30 Israel time, one participant per station. */
export function schedule(
  id: string,
  name: string,
  groupId: string,
  day: number,
  stations: string[] = ['ש״ג'],
): Schedule {
  const date = `2026-01-${String(day).padStart(2, '0')}`
  return {
    id,
    name,
    groupId,
    createdAt: `${date}T18:30:00.000Z`,
    date,
    stations: stations.map((stationName, i) => ({
      stationConfigId: `st-${i}`,
      stationName,
      stationType: 'time-based',
      participants: [
        { name: 'אורי', startTime: '20:00', endTime: '22:00', date, durationMinutes: 120 },
      ],
    })),
    unevenDistributionMode: 'equal-duration',
  }
}
