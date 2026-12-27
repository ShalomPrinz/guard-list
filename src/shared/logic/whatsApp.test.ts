import { describe, expect, it } from 'vitest'
import { canChooseWhatsApp, whatsAppIntentUrl, whatsAppShareUrl } from './whatsApp'

const TRICKY = '🔒 *סבב לילה*\n\n20:00 "אבי" & בני; א=ב #1 100%\nש״ג 50%3B +972\'(!)#Intent;end'

/** Splits an intent link the way Android does: data before the last `#Intent;`, then `;`-separated fields. */
function parseIntent(url: string) {
  const split = url.lastIndexOf('#Intent;')
  const fields = url.slice(split + '#Intent;'.length).split(';')
  return {
    data: url.slice(0, split),
    end: fields.pop(),
    fields: Object.fromEntries(
      fields.map((field) => {
        const at = field.indexOf('=')
        return [field.slice(0, at), decodeURIComponent(field.slice(at + 1))]
      }),
    ),
  }
}

describe('whatsAppShareUrl', () => {
  it('encodes the text into a wa.me link', () => {
    expect(whatsAppShareUrl('https://x.app/guest/dan')).toBe(
      'https://wa.me/?text=https%3A%2F%2Fx.app%2Fguest%2Fdan',
    )
  })
})

describe('whatsAppIntentUrl', () => {
  it('names the package of the chosen app', () => {
    expect(whatsAppIntentUrl('א', 'personal')).toBe(
      'intent://send?text=%D7%90#Intent;scheme=whatsapp;package=com.whatsapp;S.browser_fallback_url=https%3A%2F%2Fwa.me%2F%3Ftext%3D%25D7%2590;end',
    )
    expect(parseIntent(whatsAppIntentUrl('א', 'business')).fields.package).toBe('com.whatsapp.w4b')
  })

  it('carries Hebrew, line breaks, quotes and intent characters intact, in the fallback too', () => {
    const { data, fields, end } = parseIntent(whatsAppIntentUrl(TRICKY, 'personal'))
    expect(new URL(data.replace('intent:', 'https:')).searchParams.get('text')).toBe(TRICKY)
    expect(Object.keys(fields)).toEqual(['scheme', 'package', 'S.browser_fallback_url'])
    expect(new URL(fields['S.browser_fallback_url']).searchParams.get('text')).toBe(TRICKY)
    expect(end).toBe('end')
  })
})

describe('canChooseWhatsApp', () => {
  it('is for Android browsers only', () => {
    expect(canChooseWhatsApp('Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/131.0.0.0')).toBe(
      true,
    )
    expect(canChooseWhatsApp('Mozilla/5.0 (Android 14; Mobile; rv:133.0) Firefox/133.0')).toBe(true)
    expect(canChooseWhatsApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(false)
  })
})
