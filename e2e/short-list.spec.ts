import { test, expect, seed, group, member } from './fixtures'
import { GROUP_ID, createShortList, scheduleIdFromUrl, whatsapp } from './helpers/rounds'

const base = ['אבי', 'בני', 'גדי', 'דני', 'הדס']
const roster = group('מחלקה', [...base, member('ורד', { availability: 'home' })], GROUP_ID)

test.describe('short list', () => {
  test('builds a list from stations, minutes and warriors per station', async ({
    page,
    user,
    kv,
  }) => {
    await seed(page, { groups: [roster] })

    await page.getByRole('button', { name: '⚡ רשימה קצרה' }).click()
    await expect(page).toHaveURL(new RegExp(`/short-list/step1/${GROUP_ID}$`))
    await expect(page.getByRole('heading', { name: 'הגדרת עמדות' })).toBeVisible()
    await expect(page.getByText('(5 זמינים)')).toBeVisible()
    await page.getByRole('button', { name: '2', exact: true }).click()
    await page.getByPlaceholder('עמדה 1', { exact: true }).fill('ש.ג')
    await page.getByPlaceholder('עמדה 2', { exact: true }).fill('סיור')
    await page.getByRole('button', { name: 'הבא →' }).click()

    await expect(page).toHaveURL(/\/short-list\/step2$/)
    await expect(page.getByRole('heading', { name: 'הגדרת רשימה קצרה' })).toBeVisible()
    // No labels on the two number inputs: minutes per warrior, then warriors per station.
    const minutes = page.getByRole('spinbutton').nth(0)
    const perStation = page.getByRole('spinbutton').nth(1)
    await expect(minutes).toHaveValue('60')
    await expect(perStation).toHaveValue('1')
    await expect(page.getByText('סך הכל: 2 חיילים')).toBeVisible()

    // Three per station needs six, but only five are on base.
    await perStation.fill('3')
    await expect(page.getByText('סך הכל: 6 חיילים')).toBeVisible()
    await page.getByRole('button', { name: '✓ צור רשימה' }).click()
    await expect(page.getByText('סך הכל 6 חיילים נדרשים, אבל רק 5 זמינים')).toBeVisible()
    await expect(page).toHaveURL(/\/short-list\/step2$/)

    await perStation.fill('2')
    await minutes.fill('45')
    await expect(page.getByText('סך הכל: 4 חיילים')).toBeVisible()
    await page.getByRole('button', { name: '✓ צור רשימה' }).click()

    await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
    const id = scheduleIdFromUrl(page)
    await expect(whatsapp(page)).toBeVisible()
    const text = (await whatsapp(page).textContent()) ?? ''
    const match = text.match(
      /^🔒 רשימת שמירה\n\n📍 ש\.ג\n14:00 (\S+)\n14:45 (\S+)\n\n📍 סיור\n14:00 (\S+)\n14:45 (\S+)$/,
    )
    expect(match, text).not.toBeNull()
    const picked = match!.slice(1)
    expect(new Set(picked).size).toBe(4)
    for (const name of picked) expect(base).toContain(name)

    await expect
      .poll(
        async () =>
          (await kv.get<{ createdFromShortList?: boolean }>(`${user}:schedules:${GROUP_ID}:${id}`))
            ?.createdFromShortList,
      )
      .toBe(true)

    // Back returns to the short-list step 2 with the values used.
    await page.getByRole('button', { name: '← חזרה לעריכה' }).click()
    await expect(page).toHaveURL(/\/short-list\/step2$/)
    await expect(minutes).toHaveValue('45')
    await expect(perStation).toHaveValue('2')
    await expect(page.getByText('סך הכל: 4 חיילים')).toBeVisible()
  })

  test('Back from a reopened short-list result rebuilds step 2 from the saved list', async ({
    page,
    user: _user,
  }) => {
    test.fail(
      true,
      'buildShortListSessionFromSchedule looks stations up in stations_config, which the short list never saves, so Back lands on /fallback',
    )
    await seed(page, { groups: [roster] })
    await createShortList(page, { stations: 2, perStation: 2, minutesPerWarrior: 45 })

    // A reload drops the in-memory short-list session, as reopening it from history does.
    await page.reload()
    await page.getByRole('button', { name: '← חזרה לעריכה' }).click()
    await expect(page.getByRole('heading', { name: 'הגדרת רשימה קצרה' })).toBeVisible()
    await expect(page.getByRole('spinbutton').nth(0)).toHaveValue('45')
    await expect(page.getByText('סך הכל: 4 חיילים')).toBeVisible()
  })
})
