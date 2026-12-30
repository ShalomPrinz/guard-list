import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import Button from '../../../shared/ui/Button'

/** For a link that opened in the browser of someone who has the installed app, with its own storage. */
export default function OpenInAppHint() {
  const [copied, setCopied] = useState<boolean | null>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(null), 2500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-sm text-fg-muted">
        האפליקציה כבר במסך הבית שלך? העתק את הקישור, ובאפליקציה פתח קבוצה חדשה ולחץ על ״הצטרפות עם
        קישור״.
      </p>
      <Button
        variant="ghost"
        icon={copied ? Check : Copy}
        onClick={() => void copy()}
        className={copied ? '!text-success-text' : '!text-accent-text'}
      >
        {copied ? 'הועתק!' : 'העתק'}
      </Button>
      {copied === false && (
        <p role="alert" className="text-sm text-danger-text">
          ההעתקה נכשלה. אפשר להעתיק את הקישור מההודעה.
        </p>
      )}
    </div>
  )
}
