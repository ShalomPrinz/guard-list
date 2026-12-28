import { chromium } from '@playwright/test'
import { test, expect } from './fixtures'

// Installing is checked only by the full browser, in a profile of its own: the headless shell the
// other specs run in, and a private window, have no answer.
test('the browser can install the app, with its name and icons', async ({ baseURL }, testInfo) => {
  const context = await chromium.launchPersistentContext(testInfo.outputPath('profile'), {
    channel: 'chromium',
    baseURL,
  })
  const page = await context.newPage()
  await page.goto('/')
  const cdp = await context.newCDPSession(page)

  const { errors, data } = await cdp.send('Page.getAppManifest')
  expect(errors).toEqual([])
  const manifest = JSON.parse(data!) as { icons: { src: string; sizes: string }[] }
  expect(manifest).toMatchObject({ name: 'רשימת שמירה', start_url: '/', display: 'standalone' })
  // The first thing a phone paints, before the page: any other color flashes around it.
  expect(manifest).toMatchObject({ theme_color: '#ffffff', background_color: '#ffffff' })

  // The id shows the browser did look into installing; without it an empty error list means nothing.
  expect((await cdp.send('Page.getAppId')).appId).toBe(`${baseURL}/`)
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])

  // A missing file would answer with the page itself, so the pictures are really opened.
  const icons = [...manifest.icons, { src: '/apple-touch-icon.png', sizes: '180x180' }]
  for (const { src, sizes } of icons) {
    const size = await page.evaluate(async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      return `${image.naturalWidth}x${image.naturalHeight}`
    }, src)
    expect(size, src).toBe(sizes)
  }
  await context.close()
})
