import { test, expect, seed, group } from './fixtures'
import type { Schedule } from '../src/shared/types'
import {
  NIGHT_TEXT,
  back,
  expectStep,
  namesText,
  nightSchedule,
  whatsAppText,
} from './helpers/wizard'

const SQUAD = ['אבי', 'בני', 'גדי', 'דני']

test('a warrior is swapped for one left out, and the list, its backup and editing follow', async ({
  page,
  user,
  kv,
}) => {
  await seed(page, {
    groups: [group('מחלקה א', [...SQUAD, 'הדס'], 'g1')],
    schedules: [nightSchedule('g1')],
  })
  await page.goto('/schedule/s-night/result')

  // Open the list for editing once, so a session for it is already there.
  await page.getByRole('button', { name: 'חזרה לעריכה', exact: true }).click()
  await expectStep(page, 4)
  await page.getByRole('button', { name: 'צור לוח שמירה', exact: true }).click()
  await expect(page).toHaveURL(/\/schedule\/s-night\/result$/)

  await page.getByRole('button', { name: 'להחליף מישהו? · יש אחד לא משובץ', exact: true }).click()
  await expect(page).toHaveURL(/\/schedule\/s-night\/swap$/)
  await expect(page.getByRole('heading', { name: 'החלפת לוחם' })).toBeVisible()
  await page.getByRole('button', { name: 'החלף את אבי', exact: true }).click()
  await expect(page.getByRole('button', { name: 'החלף את הדס', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'סיום', exact: true }).click()

  await expect(page).toHaveURL(/\/schedule\/s-night\/result$/)
  expect(await whatsAppText(page)).toBe(NIGHT_TEXT.replace('אבי', 'הדס'))
  await expect(page.getByRole('button', { name: 'להחליף מישהו? · יש אחד לא משובץ' })).toBeVisible()
  await expect
    .poll(async () => {
      const saved = await kv.get<Schedule>(`${user}:schedules:g1:s-night`)
      return saved?.stations[0].participants[0].name
    })
    .toBe('הדס')

  await page.getByRole('button', { name: 'חזרה לעריכה', exact: true }).click()
  await expectStep(page, 4)
  await back(page)
  await expectStep(page, 3)
  // אבי waits among the unassigned at the bottom.
  await expect(namesText(page, [...SQUAD, 'הדס'])).toHaveText(['הדס', 'בני', 'גדי', 'דני', 'אבי'])
})

test('with no one left out, a warrior is taken off and his station moves up a slot', async ({
  page,
  user: _user,
}) => {
  await seed(page, {
    groups: [group('מחלקה א', SQUAD, 'g1')],
    schedules: [nightSchedule('g1')],
  })
  await page.goto('/schedule/s-night/result')
  await page.getByRole('button', { name: 'להחליף מישהו?', exact: true }).click()

  await page.getByRole('button', { name: 'החלף את אבי', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'אין מי שיחליף' })
  await dialog.getByRole('button', { name: 'ביטול', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'החלף את אבי', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'החלף את אבי', exact: true }).click()
  await dialog.getByRole('button', { name: 'הורדה מהרשימה', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'החלף את אבי', exact: true })).toBeHidden()

  await page.getByRole('button', { name: 'סיום', exact: true }).click()
  expect(await whatsAppText(page)).toBe(NIGHT_TEXT.replace('22:00 אבי\n00:00 בני', '22:00 בני'))
})

test('a chosen pair swaps, and undo puts the list and its backup back', async ({
  page,
  user,
  kv,
}) => {
  const night = nightSchedule('g1')
  const many = [0, 1, 2].map((i) => ({ ...night.stations[0], stationName: `עמדה ${i + 1}` }))
  const long = many.map((st, i) => ({
    ...st,
    participants: [0, 1, 2, 3].map((j) => ({
      ...st.participants[0],
      name: `לוחם ${i * 4 + j + 1}`,
    })),
  }))
  const placed = long.flatMap((st) => st.participants.map((p) => p.name))
  await seed(page, {
    groups: [group('מחלקה א', [...placed, 'הדס', 'נועם'], 'g1')],
    schedules: [{ ...night, stations: long }],
  })
  const savedLast = async () => {
    const saved = await kv.get<Schedule>(`${user}:schedules:g1:s-night`)
    return saved?.stations[2].participants[3].name
  }
  const undo = page.getByRole('button', { name: 'בטל את השינוי האחרון' })
  await page.goto('/schedule/s-night/swap')
  await expect(undo).toBeDisabled()

  // The available names stay in reach while the list scrolls to its last warrior.
  await page.getByRole('button', { name: 'בחירת חילוף', exact: true }).click()
  const chooser = page.getByRole('region', { name: 'בחירת חילוף' })
  await chooser.getByRole('button', { name: 'נועם', exact: true }).click()
  await page.getByRole('button', { name: /לוחם 12$/ }).click()
  await expect(chooser).toBeHidden()
  await expect(page.getByRole('button', { name: 'החלף את נועם', exact: true })).toBeInViewport()
  await expect.poll(savedLast).toBe('נועם')

  await expect(undo).toBeInViewport()
  await undo.click()
  await expect(page.getByRole('button', { name: 'החלף את לוחם 12', exact: true })).toBeInViewport()
  await expect(undo).toBeDisabled()
  await expect.poll(savedLast).toBe('לוחם 12')
})
