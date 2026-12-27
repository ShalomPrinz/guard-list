import type { Page } from '@playwright/test'
import { test, expect, seed, group, member } from './fixtures'
import { GROUP_ID } from './helpers/rounds'
import {
  back,
  drag,
  expectStep,
  namesText,
  next,
  resultScheduleId,
  setTime,
  startWizard,
} from './helpers/wizard'

const PLATOON = 'רועי'
const SERGEANTS = ['שגיא', 'תמר']
const COMMANDERS = [PLATOON, ...SERGEANTS]
const WARRIORS = Array.from({ length: 6 }, (_, i) => `לוחם ${i + 1}`)
const NAMES = [...COMMANDERS, ...WARRIORS]
const platoon = member(PLATOON, { role: 'commander', commanderRank: 'platoon-commander' })
// The first was marked before ranks existed
const sergeants = [
  member(SERGEANTS[0], { role: 'commander' }),
  member(SERGEANTS[1], { role: 'commander', commanderRank: 'sergeant' }),
]

const platoonSwitch = (page: Page) => page.getByRole('switch', { name: `גם ${PLATOON} שומר` })
const sergeantsSwitch = (page: Page) => page.getByRole('switch', { name: 'גם הסמלים שומרים' })
const nameSwitch = (page: Page, name: string) => page.getByRole('switch', { name, exact: true })
const limitSwitch = (page: Page) => page.getByRole('switch', { name: 'סיום מדויק או מספר לוחמים' })
const count = (page: Page) => page.getByLabel('כמה לוחמים שומרים')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const guards = (page: Page, n: number) => page.getByText(`× ${n} שומרים`, { exact: true })

async function openStep2(page: Page): Promise<void> {
  await seed(page, {
    groups: [group('מחלקה', [platoon, ...sergeants, ...WARRIORS], GROUP_ID)],
  })
  await startWizard(page)
  await next(page)
  await expectStep(page, 2)
  await setTime(page, 1, '02:00')
}

/** The names in Step 3's stations, in order: only their rows have a remove button. */
async function placed(page: Page, n: number): Promise<string[]> {
  await expect(button(page, 'הסר')).toHaveCount(n)
  return (await namesText(page, NAMES).allTextContents()).slice(0, n)
}

test('leaves the commanders out of a round, of its limit and of the round after it', async ({
  page,
  user: _user,
}) => {
  await openStep2(page)
  // Untouched, the platoon commander is out and the sergeants are in.
  await expect(platoonSwitch(page)).not.toBeChecked()
  await expect(sergeantsSwitch(page)).toBeChecked()
  await expect(guards(page, 8)).toBeVisible()
  await next(page)
  expect((await placed(page, 8)).sort()).toEqual([...SERGEANTS, ...WARRIORS].sort())
  await back(page)
  await platoonSwitch(page).click()
  await expect(guards(page, 9)).toBeVisible()
  await platoonSwitch(page).click()

  await sergeantsSwitch(page).click()
  await expect(guards(page, 6)).toBeVisible()
  await next(page)
  await expectStep(page, 3)
  expect((await placed(page, 6)).sort()).toEqual(WARRIORS)
  // They wait at base, and a new draw leaves them there.
  await expect(button(page, 'בסיס')).toHaveCount(3)
  await button(page, 'הגרלה מחדש').click()
  expect((await placed(page, 6)).sort()).toEqual(WARRIORS)
  // Only a drag by hand brings one in.
  await drag(page, button(page, 'גרור לא משובץ').first(), namesText(page, WARRIORS).last())
  expect((await placed(page, 7)).filter((n) => COMMANDERS.includes(n))).toHaveLength(1)

  await back(page)
  await expect(sergeantsSwitch(page)).not.toBeChecked()
  await limitSwitch(page).click()
  await button(page, 'מספר לוחמים').click()
  await count(page).fill('7')
  await expect(page.getByText('יש רק 6 לשמירה, אז כולם שומרים')).toBeVisible()
  await count(page).fill('4')
  await expect(page.getByText(/^כל לוחם שומר 90 דקות/)).toBeVisible()
  await next(page)
  const first = await placed(page, 4)
  expect(first.filter((n) => COMMANDERS.includes(n))).toEqual([])
  await next(page)
  await expectStep(page, 4)
  await button(page, 'צור לוח שמירה').click()
  const id = await resultScheduleId(page)

  // Reopened from storage, the saved round still has the choice.
  await page.reload()
  await button(page, 'חזרה לעריכה').click()
  await expectStep(page, 4)
  await back(page)
  expect(await placed(page, 4)).toEqual(first)
  await back(page)
  await expect(sergeantsSwitch(page)).not.toBeChecked()

  await page.goto(`/schedule/${id}/continue`)
  await button(page, 'התחל סבב').click()
  await next(page)
  await expectStep(page, 2)
  await expect(sergeantsSwitch(page)).not.toBeChecked()
  await setTime(page, 1, '08:00')
  await next(page)
  const second = await placed(page, 6)
  expect(second.slice(0, 2).sort()).toEqual(WARRIORS.filter((n) => !first.includes(n)))
  expect(second.slice(2)).toEqual(first)

  // Let back in, they haven't guarded yet, so they are among the first.
  await back(page)
  await sergeantsSwitch(page).click()
  await next(page)
  expect((await placed(page, 8)).slice(0, 4)).toEqual(expect.arrayContaining(SERGEANTS))
})

test('changing the switch draws the board again even when the counts stay', async ({
  page,
  user: _user,
}) => {
  await openStep2(page)
  await sergeantsSwitch(page).click()
  await limitSwitch(page).click()
  await button(page, 'מספר לוחמים').click()
  await count(page).fill('6')
  await expect(page.getByText('כולם שומרים', { exact: true })).toBeVisible()
  await next(page)
  const kept = await placed(page, 6)
  await back(page)
  await next(page)
  expect(await placed(page, 6)).toEqual(kept)

  // Six still guard, now drawn from the sergeants too.
  await back(page)
  await sergeantsSwitch(page).click()
  await next(page)
  await expect
    .poll(async () => {
      await button(page, 'הגרלה מחדש').click()
      return (await placed(page, 6)).some((n) => COMMANDERS.includes(n))
    })
    .toBe(true)
})

test('picks each sergeant by name, and carries it to an edit and to the next round', async ({
  page,
  user: _user,
}) => {
  await openStep2(page)
  const [shagi, tamar] = SERGEANTS
  // A lone commander has no switches under them.
  await platoonSwitch(page).click()
  await expect(nameSwitch(page, PLATOON)).toHaveCount(0)
  await platoonSwitch(page).click()

  // Turning the rank off closes its names, and on again starts with all of them.
  await nameSwitch(page, shagi).click()
  await expect(guards(page, 7)).toBeVisible()
  await sergeantsSwitch(page).click()
  await expect(guards(page, 6)).toBeVisible()
  await expect(nameSwitch(page, shagi)).toHaveCount(0)
  await sergeantsSwitch(page).click()
  await expect(guards(page, 8)).toBeVisible()

  await nameSwitch(page, shagi).click()
  await next(page)
  expect((await placed(page, 7)).sort()).toEqual([tamar, ...WARRIORS].sort())

  // The other one instead: as many guard, and the board is drawn again.
  await back(page)
  await nameSwitch(page, shagi).click()
  await nameSwitch(page, tamar).click()
  await next(page)
  expect((await placed(page, 7)).sort()).toEqual([shagi, ...WARRIORS].sort())
  await next(page)
  await expectStep(page, 4)
  await button(page, 'צור לוח שמירה').click()
  const id = await resultScheduleId(page)

  await page.reload()
  await button(page, 'חזרה לעריכה').click()
  await expectStep(page, 4)
  await back(page)
  await back(page)
  await expect(nameSwitch(page, shagi)).toBeChecked()
  await expect(nameSwitch(page, tamar)).not.toBeChecked()

  await page.goto(`/schedule/${id}/continue`)
  await button(page, 'התחל סבב').click()
  await next(page)
  await expectStep(page, 2)
  await expect(nameSwitch(page, shagi)).toBeChecked()
  await expect(nameSwitch(page, tamar)).not.toBeChecked()
})

test('refuses a round once every sergeant is off by name', async ({ page, user: _user }) => {
  await seed(page, { groups: [group('מחלקה', sergeants, GROUP_ID)] })
  await startWizard(page)
  await next(page)
  await expectStep(page, 2)
  await setTime(page, 1, '02:00')
  for (const name of SERGEANTS) await nameSwitch(page, name).click()
  await expect(sergeantsSwitch(page)).toBeChecked()
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('בבסיס יש רק מפקדים. יש לבחור מי מהם שומר')
  await expect(nameSwitch(page, SERGEANTS[0])).toBeFocused()
})

test('offers only the ranks at base, and refuses a round nobody guards', async ({
  page,
  user: _user,
}) => {
  const home = sergeants.map((m) => ({ ...m, availability: 'home' as const }))
  await seed(page, { groups: [group('מחלקה', [platoon, ...home], GROUP_ID)] })
  await startWizard(page)
  await next(page)
  await expectStep(page, 2)
  await expect(platoonSwitch(page)).not.toBeChecked()
  await expect(page.getByRole('switch', { name: /הסמל|שגיא|תמר/ })).toHaveCount(0)
  await setTime(page, 1, '02:00')
  await expect(page.getByText('אף אחד לא שומר')).toBeVisible()
  await next(page)
  await expect(page.getByRole('alert')).toHaveText('בבסיס יש רק מפקדים. יש לבחור מי מהם שומר')
  await expect(platoonSwitch(page)).toBeFocused()
  await platoonSwitch(page).click()
  await expect(guards(page, 1)).toBeVisible()
  await next(page)
  expect(await placed(page, 1)).toEqual([PLATOON])
})
