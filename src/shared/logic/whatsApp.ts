export type WhatsAppApp = 'personal' | 'business'

const PACKAGES: Record<WhatsAppApp, string> = {
  personal: 'com.whatsapp',
  business: 'com.whatsapp.w4b',
}

/** Opens whichever WhatsApp the phone has set as its default. */
export function whatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Only an Android browser lets a page name the app that opens. */
export function canChooseWhatsApp(userAgent: string): boolean {
  return /Android/i.test(userAgent)
}

/** An Android intent link that opens one WhatsApp app, or the regular link when that app isn't installed. */
export function whatsAppIntentUrl(text: string, app: WhatsAppApp): string {
  // The whole fallback link is encoded again: a bare `#`, `;` or `=` would end or split the intent.
  const fallback = encodeURIComponent(whatsAppShareUrl(text))
  return `intent://send?text=${encodeURIComponent(text)}#Intent;scheme=whatsapp;package=${PACKAGES[app]};S.browser_fallback_url=${fallback};end`
}
