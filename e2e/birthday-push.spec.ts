import type { Page, Worker } from '@playwright/test'
import type { Birthday } from '../src/shared/types'
import { test, expect, seed, group, member, uniqueName, type KvStore } from './fixtures'

const born = (name: string, day: number, month: number) => {
  const birthday: Birthday = { day, month, year: 2001 }
  return member(name, { details: { birthday, note: 'סוד' } })
}

/**
 * The page's browser asks for the permission and takes push subscriptions, with no real push service
 * behind it. Both outlive a reload, as real ones do.
 */
async function fakePushService(page: Page, endpoint: string) {
  await page.addInitScript((endpoint) => {
    const make = (key: string) => ({
      endpoint,
      options: {
        applicationServerKey: Uint8Array.from(
          atob(key.replace(/-/g, '+').replace(/_/g, '/')),
          (c) => c.charCodeAt(0),
        ).buffer,
      },
      toJSON: () => ({
        endpoint,
        expirationTime: null,
        // The receiver of RFC 8291's example
        keys: {
          p256dh:
            'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
          auth: 'BTBZMqHH6r4Tts7J_aSIgg',
        },
      }),
      unsubscribe: () => {
        localStorage.removeItem('__e2e_push')
        return Promise.resolve(true)
      },
    })
    // A headless browser says "denied" even when it was granted
    Object.defineProperty(Notification, 'permission', {
      get: () => localStorage.getItem('__e2e_permission') ?? 'default',
    })
    Notification.requestPermission = () => {
      if (Notification.permission === 'default') localStorage.setItem('__e2e_permission', 'granted')
      return Promise.resolve(Notification.permission)
    }
    PushManager.prototype.getSubscription = () => {
      const key = localStorage.getItem('__e2e_push')
      return Promise.resolve(key ? (make(key) as unknown as PushSubscription) : null)
    }
    PushManager.prototype.subscribe = (options) => {
      const key = options!.applicationServerKey as string
      localStorage.setItem('__e2e_push', key)
      return Promise.resolve(make(key) as unknown as PushSubscription)
    }
  }, endpoint)
}

interface Phone {
  subscription: { endpoint: string }
  birthdays: Record<string, unknown>[]
}

/** What the server holds for the phone. */
async function registered(kv: KvStore, endpoint: string) {
  const phones = (await kv.get<Record<string, Phone>>('birthdayPush:phones')) ?? {}
  return Object.values(phones).find((p) => p.subscription.endpoint === endpoint)
}

const pushSwitch = (page: Page) => page.getByRole('switch', { name: 'התראות על ימי הולדת' })

let endpoint: string

test.beforeEach(async ({ page, user: _ }) => {
  endpoint = `https://fcm.googleapis.com/fcm/send/${uniqueName()}`
  await fakePushService(page, endpoint)
})

async function switchOn(page: Page): Promise<Worker> {
  await page.goto('/group/g1/birthdays')
  await pushSwitch(page).click()
  await expect(page.getByText('בבוקר יום ההולדת, מכל הקבוצות בטלפון הזה.')).toBeVisible()
  await expect(pushSwitch(page)).toHaveAttribute('aria-checked', 'true')
  const [worker] = page.context().serviceWorkers()
  return worker ?? page.context().waitForEvent('serviceworker')
}

test.describe('switch', () => {
  test.beforeEach(({ context }) => context.grantPermissions(['notifications']))

  test('registers every group, follows the changes and forgets the phone', async ({ page, kv }) => {
    const groups = [
      group('צוות', [born('דנה', 1, 1), 'אבי'], 'g1'),
      group('ב', [born('גל', 29, 2)], 'g2'),
    ]
    await seed(page, { groups })
    await page.goto('/group/g1/birthdays')
    await expect(page.getByText('השמות והתאריכים יישמרו בשרת')).toBeVisible()
    await switchOn(page)
    // No year and no note
    expect((await registered(kv, endpoint))?.birthdays).toEqual([
      { groupId: 'g1', memberId: 'm-דנה', name: 'דנה', day: 1, month: 1 },
      { groupId: 'g2', memberId: 'm-גל', name: 'גל', day: 29, month: 2 },
    ])

    await page.goto('/')
    const row = page.getByRole('listitem').filter({ has: page.getByText('ב', { exact: true }) })
    await row.getByRole('button', { name: 'מחיקה' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'מחיקה' }).click()
    await expect
      .poll(async () => (await registered(kv, endpoint))?.birthdays.map((b) => b.name))
      .toEqual(['דנה'])

    await page.goto('/group/g1/birthdays')
    await expect(pushSwitch(page)).toHaveAttribute('aria-checked', 'true')
    await pushSwitch(page).click()
    await expect(pushSwitch(page)).toHaveAttribute('aria-checked', 'false')
    await expect(page.getByText('השמות והתאריכים יישמרו בשרת')).toBeVisible()
    expect(await registered(kv, endpoint)).toBeUndefined()
  })

  test('answers the tap at once, and a failure never looks on', async ({ page, kv }) => {
    await seed(page, { groups: [group('צוות', [born('דנה', 1, 1)], 'g1')] })
    await page.goto('/group/g1/birthdays')
    await page.route('**/api/kv', (route) => route.abort())
    await pushSwitch(page).click()
    await expect(page.getByText('מפעיל...')).toBeVisible()
    await expect(page.getByRole('alert')).toContainText('אין כרגע חיבור לשרת')
    await expect(pushSwitch(page)).toHaveAttribute('aria-checked', 'false')

    await page.unroute('**/api/kv')
    await switchOn(page)

    // Off with no connection: off here at once, and the server is told when it returns
    await page.route('**/api/kv', (route) => route.abort())
    await pushSwitch(page).click()
    await expect(page.getByText('יימחקו מהשרת כשיהיה חיבור')).toBeVisible()
    expect(await registered(kv, endpoint)).toBeDefined()
    await page.unroute('**/api/kv')
    await page.reload()
    await expect.poll(() => registered(kv, endpoint)).toBeUndefined()
  })
})

test('says when notifications are blocked, with no switch', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('__e2e_permission', 'denied'))
  await seed(page, { groups: [group('צוות', [born('דנה', 1, 1)], 'g1')] })
  await page.goto('/group/g1/birthdays')
  await expect(page.getByText(/ההתראות חסומות/)).toBeVisible()
  await expect(pushSwitch(page)).toHaveCount(0)
})

test.describe('notification', () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(['notifications'])
    await seed(page, { groups: [group('צוות', [born('דנה', 1, 1), 'אבי', 'בני'], 'g1')] })
  })

  /**
   * Delivers a push through the browser, as the push service would, and returns what the worker shows. A
   * headless browser refuses to show a notification, so the worker's one call for it is recorded instead.
   */
  async function push(page: Page, worker: Worker, data: string) {
    await worker.evaluate(() => {
      const { registration } = self as unknown as { registration: ServiceWorkerRegistration }
      registration.showNotification = (title, options) => {
        Object.assign(self, { shown: { title, ...options } })
        return Promise.resolve()
      }
    })
    const cdp = await page.context().newCDPSession(page)
    const found = new Promise<string>((resolve) =>
      cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
        if (registrations[0]) resolve(registrations[0].registrationId)
      }),
    )
    await cdp.send('ServiceWorker.enable')
    const origin = new URL(page.url()).origin
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin,
      registrationId: await found,
      data,
    })
    const shown = () =>
      worker.evaluate(() => (self as { shown?: { title: string } & NotificationOptions }).shown)
    await expect.poll(shown).toBeDefined()
    return (await shown())!
  }

  /** A tap on the notification last shown; the address the worker opened in a new window, if any. */
  function tap(worker: Worker) {
    return worker.evaluate(async () => {
      const scope = self as unknown as {
        shown: NotificationOptions
        clients: { openWindow: (url: string) => Promise<null> }
      }
      let opened: string | undefined
      scope.clients.openWindow = (url) => {
        opened = url
        return Promise.resolve(null)
      }
      const work: Promise<unknown>[] = []
      const event = Object.assign(new Event('notificationclick'), {
        notification: { data: scope.shown.data as unknown, close: () => {} },
        waitUntil: (promise: Promise<unknown>) => void work.push(promise),
      })
      self.dispatchEvent(event)
      await Promise.all(work)
      return opened
    })
  }

  const MESSAGE = {
    title: 'היום יום ההולדת של דנה',
    body: 'ברכה מוכנה מחכה לשליחה',
    url: `/group/g1/message/${encodeURIComponent('m-דנה')}`,
  }
  const greeting = (page: Page) => page.getByRole('heading', { name: 'יום הולדת לדנה' })

  test('shows what the server wrote, and a tap opens the message in the open app', async ({
    page,
  }) => {
    const worker = await switchOn(page)
    const { title, body, url } = MESSAGE
    expect(await push(page, worker, JSON.stringify(MESSAGE))).toMatchObject({
      title,
      body,
      data: { url },
    })
    expect(await tap(worker)).toBeUndefined()
    await expect(greeting(page)).toBeVisible()
  })

  test('shows something even when it cannot be read', async ({ page }) => {
    const worker = await switchOn(page)
    expect(await push(page, worker, 'not json')).toMatchObject({
      title: 'יש היום יום הולדת',
      data: { url: '/' },
    })
  })

  test('with the app closed opens the message in a new window', async ({ page, context }) => {
    const worker = await switchOn(page)
    await push(page, worker, JSON.stringify(MESSAGE))
    const guest = await context.newPage()
    await guest.goto('/guest/someone')
    await page.goto('about:blank')
    expect(await tap(worker)).toBe(MESSAGE.url)
    expect(guest.url()).toContain('/guest/someone')

    await page.goto(MESSAGE.url)
    await expect(greeting(page)).toBeVisible()
  })

  test('a person removed meanwhile leads to a page that says so', async ({ page }) => {
    await page.goto('/group/g1/message/gone')
    await expect(page.getByText('החבר לא נמצא.')).toBeVisible()
    await page.getByRole('button', { name: 'לדף הבית', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'קבוצות שמורות' })).toBeVisible()
  })

  test('asks before leaving a list being made', async ({ page }) => {
    const worker = await switchOn(page)
    await push(page, worker, JSON.stringify(MESSAGE))
    await page.goto('/')
    await page.getByRole('button', { name: 'צור לוח שמירה' }).click()
    await expect(page).toHaveURL(/step1/)
    await tap(worker)
    const question = page.getByRole('dialog')
    await expect(question).toContainText('מה שעוד לא נשמר במסך הזה יימחק')
    await question.getByRole('button', { name: 'ביטול' }).click()
    await expect(page).toHaveURL(/step1/)

    await push(page, worker, JSON.stringify(MESSAGE))
    await tap(worker)
    await question.getByRole('button', { name: 'מעבר' }).click()
    await expect(greeting(page)).toBeVisible()
  })
})
