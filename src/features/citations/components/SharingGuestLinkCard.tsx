import { useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'
import { getUsername } from '../../../services/userStorage'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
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
    <Card className="mb-4">
      <h2 className="mb-3 text-sm font-semibold text-fg">קישור לטופס הוספת ציטוטים לאוסף שלך</h2>
      <div className="flex gap-3">
        <Button
          variant={linkCopied ? 'success' : 'secondary'}
          icon={linkCopied ? Check : Copy}
          onClick={handleCopyGuestLink}
          className="flex-1"
        >
          {linkCopied ? 'הועתק!' : 'העתק קישור'}
        </Button>
        <Button variant="success" icon={Send} onClick={handleShareWhatsApp} className="flex-1">
          שתף בוואצאפ
        </Button>
      </div>
    </Card>
  )
}
