import type { Locator, Page } from '@playwright/test'
import { test, expect, seed, group } from './fixtures'
import { schedule } from './helpers/home'
import { back, toStep4 } from './helpers/wizard'

// A headless browser has no on-screen keyboard, so a spec shrinks what a keyboard would: the whole
// page (Chrome and Firefox on Android) or only `visualViewport` (iOS Safari, some in-app browsers).
const PHONE = { width: 360, height: 700 }
const KEYBOARD = 300

type Kind = 'resizes the page' | 'covers the page'

test.use({ viewport: PHONE })

async function fakeVisualViewport(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let covered = 0
    const height = () => window.innerHeight - covered
    Object.defineProperty(window.visualViewport!, 'height', { get: height })
    window.addEventListener('e2e-keyboard', (e) => {
      covered = (e as CustomEvent<number>).detail
      window.visualViewport!.dispatchEvent(new Event('resize'))
    })
  })
}

async function setKeyboard(page: Page, kind: Kind, height: number): Promise<void> {
  if (kind === 'resizes the page') {
    await page.setViewportSize({ ...PHONE, height: PHONE.height - height })
  } else {
    await page.evaluate(
      (detail) => window.dispatchEvent(new CustomEvent('e2e-keyboard', { detail })),
      height,
    )
  }
}

/** Which parts of the field, its label included, can't be seen above the keyboard: off screen or under a bar. */
function hiddenParts(field: Locator): Promise<string[]> {
  return field.evaluate((el, visible) => {
    const isSeen = (part: Element, y: number) => {
      const { left, width } = part.getBoundingClientRect()
      return y >= 0 && y <= visible && part.contains(document.elementFromPoint(left + width / 2, y))
    }
    const { top, bottom } = el.getBoundingClientRect()
    const hidden = Object.entries({ top: top + 3, middle: (top + bottom) / 2, bottom: bottom - 3 })
      .filter(([, y]) => !isSeen(el, y))
      .map(([name, y]) => `${name} at ${Math.round(y)}`)
    const label = (el as HTMLInputElement).labels?.[0]
    const box = label?.getBoundingClientRect()
    // A visually hidden label is 1px tall.
    if (label && box && box.height > 1 && !isSeen(label, box.top + 3))
      hidden.push(`label at ${Math.round(box.top)}`)
    return hidden
  }, PHONE.height - KEYBOARD)
}

const names = ['אבי', 'בני', 'גדי', 'דני', 'הדס', 'ורד', 'זיו', 'חן', 'טל', 'יעל', 'כרמל', 'לירון']

async function open(page: Page, path: string): Promise<void> {
  await seed(page, {
    groups: [group('צוות', names, 'g1')],
    schedules: [schedule('s1', 'ערב', 'g1', 10, ['ש״ג', 'סיור', 'מגדל'])],
    citations: [{ id: 'c1', text: 'שומר ישראל', author: 'אבי', usedInListIds: [] }],
  })
  await page.goto(path)
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

async function step2(page: Page): Promise<void> {
  await open(page, '/')
  await button(page, 'צור לוח שמירה')
  await button(page, 'הבא')
}

async function review(page: Page): Promise<void> {
  await open(page, '/')
  await toStep4(page, { stations: ['ש.ג', 'סיור'], end: '08:00' })
}

async function openLastMember(page: Page): Promise<void> {
  await open(page, '/group/g1/edit')
  await button(page, 'לירון')
  await button(page, 'עריכה')
}

/** Every control that opens the keyboard, reached and focused the way a user does. */
const fields: Record<string, (page: Page) => Promise<Locator>> = {
  'name draw, the post': async (page) => {
    await open(page, '/short-list/step1/g1')
    return page.getByLabel('עמדה / אחריות')
  },
  'name draw, number of warriors': async (page) => {
    await open(page, '/short-list/step1/g1')
    return page.getByLabel('מספר לוחמים')
  },
  'name draw, minutes per warrior': async (page) => {
    await open(page, '/short-list/step1/g1')
    await button(page, 'רשימת שמירה')
    return page.getByLabel('זמן שמירה לחייל (דקות)')
  },
  'step 1, custom station count': async (page) => {
    await open(page, '/schedule/new/step1')
    await button(page, 'אחר')
    return page.getByPlaceholder('מספר עמדות')
  },
  'step 1, last station name': async (page) => {
    await open(page, '/schedule/new/step1')
    await button(page, '4')
    return page.getByPlaceholder('עמדה 4', { exact: true })
  },
  'step 2, fixed duration': async (page) => {
    await step2(page)
    await button(page, 'זמן קבוע לכל לוחם')
    return page.getByPlaceholder('למשל: 90')
  },
  'step 2, number of warriors': async (page) => {
    await step2(page)
    await page.getByRole('switch', { name: 'סיום מדויק או מספר לוחמים' }).click()
    await button(page, 'מספר לוחמים')
    return page.getByLabel('כמה לוחמים שומרים')
  },
  'review, round name': async (page) => {
    await review(page)
    return page.getByRole('textbox').first()
  },
  'order, station duration': async (page) => {
    await review(page)
    await back(page)
    await page
      .getByRole('button', { name: /הגדרות תזמון/ })
      .last()
      .click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: 'זמן קבוע לכל לוחם' }).click()
    return sheet.getByLabel('משך קבוע לכל לוחם (דקות)')
  },
  'review, quote': async (page) => {
    await review(page)
    return page.getByLabel('ציטוט', { exact: true })
  },
  'review, quote author': async (page) => {
    await review(page)
    await page.getByLabel('ציטוט', { exact: true }).fill('שומר ישראל')
    return page.getByLabel('מחבר הציטוט')
  },
  'result, round name in place': async (page) => {
    await open(page, '/schedule/s1/result')
    await page.getByTitle('לחץ לשינוי שם').click()
    return page.getByLabel('שם הסבב')
  },
  'result, WhatsApp text': async (page) => {
    await open(page, '/schedule/s1/result')
    await button(page, 'ערוך טקסט')
    return page.getByRole('textbox')
  },
  'continue round, name': async (page) => {
    await open(page, '/schedule/s1/continue')
    return page.getByRole('textbox')
  },
  'unite, search': async (page) => {
    await open(page, '/schedule/s1/unite-picker')
    return page.getByLabel('חיפוש')
  },
  'new group, name': async (page) => {
    await open(page, '/')
    await button(page, 'קבוצה חדשה')
    return page.getByLabel('שם הקבוצה')
  },
  'new group, a pasted link': async (page) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
    await open(page, '/')
    await button(page, 'קבוצה חדשה')
    await button(page, 'הצטרפות עם קישור')
    return page.getByLabel('הקישור לקבוצה')
  },
  'group, name': async (page) => {
    await open(page, '/group/g1/edit')
    return page.getByLabel('שם הקבוצה')
  },
  'member details, birth year': async (page) => {
    await openLastMember(page)
    return page.getByLabel('שנת לידה')
  },
  'member details, habit': async (page) => {
    await openLastMember(page)
    return page.getByLabel('הרגלים')
  },
  'member details, note': async (page) => {
    await openLastMember(page)
    await button(page, 'הוספת הערה')
    return page.getByLabel('הערה')
  },
  'member details, name': async (page) => {
    await openLastMember(page)
    await button(page, 'שינוי שם')
    return page.getByLabel('שם החבר')
  },
  'birthday message, last sentence': async (page) => {
    await open(page, '/group/g1/edit')
    await button(page, 'לירון')
    await button(page, 'הודעה')
    for (let i = 0; i < 5; i++) await button(page, 'עוד משפט')
    await page.getByTitle('עריכת המשפט').last().click()
    return page.getByLabel('המשפט', { exact: true })
  },
  'group, new member': async (page) => {
    await open(page, '/group/g1/edit')
    return page.getByLabel('שם חבר חדש')
  },
  'group, many members': async (page) => {
    await open(page, '/group/g1/edit')
    await button(page, 'הוסף מספר חברים בבת אחת')
    return page.getByLabel('רשימת שמות')
  },
  'citations, search': async (page) => {
    await open(page, '/citations')
    return page.getByLabel('חיפוש ציטוטים')
  },
  'citation form, text': async (page) => {
    await open(page, '/citations')
    await button(page, 'הוסף ציטוט')
    return page.getByLabel('טקסט הציטוט')
  },
  'citation form, text of an existing one': async (page) => {
    await open(page, '/citations')
    await button(page, 'שומר ישראל')
    return page.getByLabel('טקסט הציטוט')
  },
  'citation form, author': async (page) => {
    await open(page, '/citations')
    await button(page, 'הוסף ציטוט')
    return page.getByLabel('מחבר', { exact: true })
  },
  'guest page, text': async (page) => {
    await page.goto('/guest/someone')
    return page.getByLabel('טקסט הציטוט')
  },
  'guest page, author': async (page) => {
    await page.goto('/guest/someone')
    return page.getByLabel('מחבר', { exact: true })
  },
}

/** Those of them that a tap opens: the cursor is in at once, with no second tap. */
const openedByTap = [
  'step 1, custom station count',
  'step 2, fixed duration',
  'step 2, number of warriors',
  'order, station duration',
  'result, round name in place',
  'result, WhatsApp text',
  'new group, name',
  'new group, a pasted link',
  'member details, note',
  'member details, name',
  'birthday message, last sentence',
  'group, many members',
  'citation form, text',
  'citation form, text of an existing one',
]

test.describe('a tap that opens a field puts the cursor in it', () => {
  for (const name of openedByTap) {
    test(name, async ({ page, user: _ }) => {
      await expect(await fields[name](page)).toBeFocused()
    })
  }

  test('after the last character, where there is text already', async ({ page, user: _ }) => {
    const filled = [
      'result, WhatsApp text',
      'member details, name',
      'birthday message, last sentence',
      'citation form, text of an existing one',
      'order, station duration',
    ]
    for (const name of filled) {
      const field = await fields[name](page)
      const before = await field.inputValue()
      expect(before, name).not.toBe('')
      await page.keyboard.type('5')
      await expect(field, name).toHaveValue(`${before}5`)
    }
  })

  test('review, the quote, only once a tap picks the manual kind', async ({ page, user: _ }) => {
    await review(page)
    const quote = page.getByLabel('ציטוט', { exact: true })
    await expect(quote).not.toBeFocused()
    await button(page, 'ציטוט אקראי')
    await button(page, 'ציטוט ידני')
    await expect(quote).toBeFocused()
  })
})

for (const kind of ['resizes the page', 'covers the page'] as const) {
  test.describe(`a keyboard that ${kind}`, () => {
    test.beforeEach(async ({ page }) => {
      if (kind === 'covers the page') await fakeVisualViewport(page)
    })

    for (const [name, reach] of Object.entries(fields)) {
      test(`leaves the field in view: ${name}`, async ({ page, user: _ }) => {
        const field = await reach(page)
        await field.click()
        await setKeyboard(page, kind, KEYBOARD)
        await expect.poll(() => hiddenParts(field)).toEqual([])
      })
    }

    test('shows the end of a long text, where the cursor is', async ({ page, user: _ }) => {
      const stations = names.flatMap((n) => [n, `${n} ב`])
      await seed(page, {
        groups: [group('צוות', names, 'g1')],
        schedules: [schedule('s1', 'ערב', 'g1', 10, stations)],
      })
      await page.goto('/schedule/s1/result')
      await button(page, 'ערוך טקסט')
      const field = page.getByRole('textbox')
      const belowEdge = () =>
        field.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop))
      expect(await field.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
      expect(await belowEdge()).toBeLessThanOrEqual(1)
      await setKeyboard(page, kind, KEYBOARD)
      await expect.poll(() => hiddenParts(field)).toEqual([])
      await expect.poll(belowEdge).toBeLessThanOrEqual(1)
    })

    test('leaves the username in view on the first screen', async ({ page }) => {
      await page.goto('/')
      const field = page.getByLabel('שם משתמש')
      await expect(field).toBeFocused()
      await setKeyboard(page, kind, KEYBOARD)
      await expect.poll(() => hiddenParts(field)).toEqual([])
    })

    test('follows the focus from field to field and shows an error', async ({ page, user: _ }) => {
      const post = await fields['name draw, the post'](page)
      const count = page.getByLabel('מספר לוחמים')
      await count.fill('99')
      await post.click()
      await setKeyboard(page, kind, KEYBOARD)
      await expect.poll(() => hiddenParts(post)).toEqual([])
      // Past the minus button
      await page.keyboard.press('Tab')
      await page.keyboard.press('Tab')
      await expect(count).toBeFocused()
      await expect.poll(() => hiddenParts(count)).toEqual([])
      const note = page.getByText('יש רק 12 זמינים')
      await expect.poll(() => hiddenParts(note)).toEqual([])
    })

    test('puts the page back when it closes', async ({ page, user: _ }) => {
      const field = await fields['review, quote author'](page)
      await field.click()
      const before = await page.evaluate(() => window.scrollY)
      await setKeyboard(page, kind, KEYBOARD)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
      await setKeyboard(page, kind, 0)
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before)
    })

    test('leaves the page where the user scrolled it', async ({ page, user: _ }) => {
      const field = await fields['review, quote author'](page)
      await field.click()
      await setKeyboard(page, kind, KEYBOARD)
      await expect.poll(() => hiddenParts(field)).toEqual([])
      await page.mouse.move(PHONE.width / 2, 150)
      await page.mouse.wheel(0, -400)
      await page.waitForTimeout(300)
      const scrolled = await page.evaluate(() => window.scrollY)
      await setKeyboard(page, kind, 0)
      await page.waitForTimeout(100)
      expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
    })
  })
}
