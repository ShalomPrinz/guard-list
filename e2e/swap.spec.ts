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
