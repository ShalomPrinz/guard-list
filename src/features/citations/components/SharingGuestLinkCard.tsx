import { useState } from 'react'
import { getUsername } from '../../../services/userStorage'
import { guestLinkUrl, whatsAppShareUrl } from '../logic/sharingCenter'

export default function SharingGuestLinkCard() {
  const [linkCopied, setLinkCopied] = useState(false)

  function handleCopyGuestLink() {
    const username = getUsername()
    if (!username) return
    const url = guestLinkUrl(window.location.origin, username)
    void navigator.clipboard.writeText(url).then(() => {
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    })
  }

  function handleShareWhatsApp() {
    const username = getUsername()
    if (!username) return
    const url = guestLinkUrl(window.location.origin, username)
    window.open(whatsAppShareUrl(url), '_blank')
  }

  return (
    <div className="mb-4 rounded-2xl bg-white px-4 py-4 dark:bg-gray-800">
      <h2 className="mb-3 text-sm font-semibold text-gray-700 dark:text-gray-300">
        קישור לטופס הוספת ציטוטים לאוסף שלך -
      </h2>
      <div className="flex gap-2">
        <button
          onClick={handleCopyGuestLink}
          className={`min-h-[44px] flex-1 rounded-2xl py-3 text-sm font-semibold transition-colors ${linkCopied ? 'bg-green-700 text-white' : 'bg-gray-200 text-gray-900 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:active:bg-gray-600'}`}
        >
          {linkCopied ? '✓ הועתק!' : '📋 העתק קישור'}
        </button>
        <button
          onClick={handleShareWhatsApp}
          className="min-h-[44px] flex-1 rounded-2xl bg-green-600 py-3 text-sm font-semibold text-white active:bg-green-700"
        >
          📤 שתף בוואטסאפ
        </button>
      </div>
    </div>
  )
}
