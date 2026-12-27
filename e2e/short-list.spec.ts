import type { Page } from '@playwright/test'
import { test, expect, seed, group, member } from './fixtures'
import {
  GROUP_ID,
  createShortList,
  expectWhatsApp,
  schedule,
  scheduleIdFromUrl,
  station,
} from './helpers/rounds'

const base = ['אבי', 'בני', 'גדי', 'דני', 'הדס']
const roster = group('מחלקה', [...base, member('ורד', { availability: 'home' })], GROUP_ID)
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const drawn = (page: Page) => page.getByRole('listitem').allTextContents()

test.describe('name draw', () => {
  test('sends the drawn names at once, with the post and nothing else', async ({
    page,
    user: _user,
  }) => {
    await page.addInitScript(() => {
      const links: string[] = []
      Object.assign(window, { opened: links })
      window.open = (url) => {
        links.push(String(url))
        return null
      }
    })
    await seed(page, { groups: [roster] })
    await button(page, 'הגרלת שמות').tap()
    await expect(page).toHaveURL(new RegExp(`/short-list/step1/${GROUP_ID}$`))
    await page.getByLabel('עמדה / אחריות').fill('ניקיון מועדון')
    await button(page, 'עוד לוחם').tap()
    await button(page, 'עוד לוחם').tap()
    await button(page, 'הגרלה מחדש').tap()
    const names = await drawn(page)
    expect(names).toHaveLength(3)

    await button(page, 'שלח בוואצאפ').tap()
    const [link] = await page.evaluate(() => (window as unknown as { opened: string[] }).opened)
    expect(new URL(link).searchParams.get('text')).toBe(['📍 ניקיון מועדון', ...names].join('\n'))

    await page.goto('/')
    await expect(page.getByText('אין לוחות שמירה עדיין.')).toBeVisible()
  })

  test('turns the same names into a guard list, and back', async ({ page, user, kv }) => {
    await seed(page, { groups: [roster] })
    await button(page, 'הגרלת שמות').click()
    await page.getByLabel('עמדה / אחריות').fill('ש.ג')
    await page.getByLabel('מספר לוחמים').fill('3')
    const names = await drawn(page)
    await button(page, 'רשימת שמירה').click()

    await expect(page.getByRole('heading', { name: 'זמני השמירה' })).toBeVisible()
    await expect(page.getByText(names.join(', '))).toBeVisible()
    const minutes = page.getByLabel('זמן שמירה לחייל (דקות)')
    await expect(minutes).toHaveValue('60')
    await minutes.fill('45')
    await button(page, 'צור רשימה').click()
    await expect(page).toHaveURL(/\/schedule\/[^/]+\/result$/)
    const list = (name: string, times: string[]) => [
      `🔒 ${name}`,
      '',
      '📍 ש.ג',
      ...names.map((n, i) => `${times[i]} ${n}`),
    ]
    await expectWhatsApp(page, list('רשימת שמירה', ['14:00', '14:45', '15:30']))
    const id = scheduleIdFromUrl(page)
    await expect
      .poll(
        async () =>
          (await kv.get<{ createdFromShortList?: boolean }>(`${user}:schedules:${GROUP_ID}:${id}`))
            ?.createdFromShortList,
      )
      .toBe(true)

    // A reload drops the draw in memory, as reopening the list another day does.
    await page.reload()
    await button(page, 'חזרה לעריכה').click()
    await expect(minutes).toHaveValue('45')
    await minutes.fill('30')
    await button(page, 'חזרה').click()
    await expect(page.getByLabel('עמדה / אחריות')).toHaveValue('ש.ג')
    expect(await drawn(page)).toEqual(names)
    await button(page, 'רשימת שמירה').click()
    await button(page, 'צור רשימה').click()
    await expectWhatsApp(page, list('רשימת שמירה', ['14:00', '14:30', '15:00']))
    expect(scheduleIdFromUrl(page)).toBe(id)
  })

  test('a list saved with two stations keeps both when its hours change', async ({
    page,
    user: _user,
  }) => {
    const saved = schedule(
      's1',
      'ערב',
      [
        station('a', 'ש.ג', [
          ['14:00', '15:00', 'גדי'],
          ['15:00', '16:00', 'אבי'],
        ]),
        station('b', 'סיור', [
          ['14:00', '15:00', 'הדס'],
          ['15:00', '16:00', 'בני'],
        ]),
      ],
      { createdFromShortList: true },
    )
    await seed(page, { groups: [roster], schedules: [saved] })
    await page.goto('/schedule/s1/result')
    await button(page, 'חזרה לעריכה').click()
    await page.getByLabel('זמן שמירה לחייל (דקות)').fill('30')
    await button(page, 'צור רשימה').click()
    await expectWhatsApp(page, [
      '🔒 ערב',
      '',
      '📍 ש.ג',
      '14:00 גדי',
      '14:30 אבי',
      '',
      '📍 סיור',
      '14:00 הדס',
      '14:30 בני',
    ])
  })

  test('a list made from a draw goes on to another round', async ({ page, user: _user }) => {
    await seed(page, { groups: [roster] })
    await createShortList(page, { warriors: 2, minutesPerWarrior: 60 })
    await button(page, 'המשך סבב').click()
    await button(page, 'התחל סבב').click()
    await expect(page).toHaveURL(/\/schedule\/new\/step1$/)
    await expect(page.getByPlaceholder('עמדה 1', { exact: true })).toHaveValue('עמדה')
  })
})
