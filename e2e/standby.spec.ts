import type { Locator, Page } from '@playwright/test'
import { test, expect, seed, group, member } from './fixtures'
import { GROUP_ID, expectWhatsApp, whatsapp } from './helpers/rounds'

const squad = group(
  'מחלקה',
  [
    member('רועי', { role: 'commander' }),
    member('שגיא', { role: 'commander', commanderRank: 'platoon-commander', availability: 'home' }),
    'אבי',
    'בני',
    'גדי',
    member('דני', { availability: 'home' }),
  ],
  GROUP_ID,
)

/** A member's row: the list item holding the name and its availability toggle. */
function memberRow(page: Page, name: string): Locator {
  return page.getByRole('listitem').filter({ hasText: name })
}

test.describe('standby squad', () => {
  test('builds the standby text from title, note, commander and warriors, saving nothing', async ({
    page,
    context,
    user: _user,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await seed(page, { groups: [squad] })

    await page.getByRole('button', { name: 'כיתת כוננות' }).click()
    await expect(page).toHaveURL(/\/standby$/)
    // One group: its name is shown instead of a selector.
    await expect(page.getByText('מחלקה', { exact: true })).toBeVisible()
    await expect(page.getByRole('combobox')).toHaveCount(0)

    // Defaults: every base warrior selected, a start-time note, no commander.
    const headline = page.getByRole('button', { name: /^כותרת והערה/ })
    await expect(headline).toContainText('כיתת כוננות - החל מהשעה 22:00')
    await headline.click()
    await expect(page.getByRole('switch', { name: 'הוסף הערה' })).toBeChecked()
    await expectWhatsApp(page, [
      '*כיתת כוננות* - החל מהשעה 22:00',
      '',
      '1. אבי',
      '2. בני',
      '3. גדי',
    ])
    await expect(page.getByRole('checkbox', { name: 'שגיא' })).toBeDisabled()
    await expect(page.getByRole('checkbox', { name: 'דני' })).toHaveCount(0)

    // Commander, a deselected warrior and a warrior brought back to base for this screen only.
    await page.getByRole('checkbox', { name: 'רועי' }).check()
    await page.getByRole('checkbox', { name: 'בני' }).uncheck()
    await memberRow(page, 'דני').getByRole('button', { name: 'בית' }).click()
    await page.getByRole('checkbox', { name: 'דני' }).check()
    await expectWhatsApp(page, [
      '*כיתת כוננות* - החל מהשעה 22:00',
      '',
      'מפקד: רועי',
      '',
      '1. אבי',
      '2. גדי',
      '3. דני',
    ])

    // Title and a free-text note.
    // The title input has no label association; it is the first textbox on the screen.
    await page.getByRole('textbox').first().fill('כוננות לילה')
    await page.getByRole('button', { name: 'טקסט חופשי' }).click()
    await page.getByPlaceholder('הזן טקסט חופשי...').fill('להיות מוכנים ליד הש.ג')
    await expectWhatsApp(page, [
      '*כוננות לילה*',
      '',
      '> להיות מוכנים ליד הש.ג',
      '',
      'מפקד: רועי',
      '',
      '1. אבי',
      '2. גדי',
      '3. דני',
    ])

    // Sending the commander home drops the commander line; no note leaves the bare title.
    await memberRow(page, 'רועי').getByRole('button', { name: 'בסיס' }).click()
    await expect(page.getByRole('checkbox', { name: 'רועי' })).toBeDisabled()
    await page.getByRole('switch', { name: 'הוסף הערה' }).click()
    await expectWhatsApp(page, ['*כוננות לילה*', '', '1. אבי', '2. גדי', '3. דני'])

    // Select all / deselect all; with nobody picked there is nothing to send.
    await page.getByRole('button', { name: 'בחר הכל' }).click()
    await expectWhatsApp(page, ['*כוננות לילה*', '', '1. אבי', '2. בני', '3. גדי', '4. דני'])
    await page.getByRole('button', { name: 'בטל הכל' }).click()
    await expect(whatsapp(page)).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'העתק' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'שלח בוואצאפ' })).toBeDisabled()
    await page.getByRole('button', { name: 'בחר הכל' }).click()

    // An edited text is what gets copied and shared, until the original is restored.
    const original = ['*כוננות לילה*', '', '1. אבי', '2. בני', '3. גדי', '4. דני']
    await page.getByRole('button', { name: 'ערוך טקסט' }).click()
    // The edit box has no label; it is the last textbox, after the title input.
    await page.getByRole('textbox').last().fill('כוננות: כולם לש.ג')
    await page.getByRole('button', { name: 'אשר', exact: true }).click()
    await expectWhatsApp(page, 'כוננות: כולם לש.ג')
    await page.getByRole('button', { name: 'העתק' }).click()
    await expect(page.getByRole('button', { name: 'הועתק!' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('כוננות: כולם לש.ג')

    await context.route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ body: 'ok' }))
    const popupPromise = page.waitForEvent('popup')
    await page.getByRole('button', { name: 'שלח בוואצאפ' }).click()
    const popup = await popupPromise
    await expect.poll(() => new URL(popup.url()).searchParams.get('text')).toBe('כוננות: כולם לש.ג')
    await popup.close()

    await page.getByRole('button', { name: 'חזור לטקסט המקורי' }).click()
    await expectWhatsApp(page, original)

    // Nothing is saved: a reload brings back the defaults and the group's own availability.
    await page.reload()
    await expectWhatsApp(page, [
      '*כיתת כוננות* - החל מהשעה 22:00',
      '',
      '1. אבי',
      '2. בני',
      '3. גדי',
    ])
    await expect(page.getByRole('checkbox', { name: 'דני' })).toHaveCount(0)
    await expect(page.getByRole('checkbox', { name: 'רועי' })).toBeEnabled()

    await page.getByRole('button', { name: 'חזרה', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
  })

  test('with several groups, switching group resets the selection to its base warriors', async ({
    page,
    user: _user,
  }) => {
    await seed(page, {
      groups: [squad, group('צוות ב', ['זיו', member('חן', { availability: 'home' }), 'טל'], 'g2')],
    })
    await page.goto('/standby')

    await page.getByRole('checkbox', { name: 'רועי' }).check()
    await expect(page.getByRole('combobox')).toHaveValue(GROUP_ID)
    await page.getByRole('combobox').selectOption({ label: 'צוות ב' })
    await expectWhatsApp(page, ['*כיתת כוננות* - החל מהשעה 22:00', '', '1. זיו', '2. טל'])
    await expect(page.getByRole('checkbox', { name: 'רועי' })).toHaveCount(0)
  })
})
