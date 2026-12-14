import { useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'
import BottomBar from './BottomBar'
import Button from './Button'

/** Sticky Copy / Share-to-WhatsApp bar for a finished text; render it last in the screen. `disabled` while there is nothing to share. */
export default function ShareBar({ text, disabled }: { text: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // clipboard not available
    }
  }

  return (
    <BottomBar>
      <Button
        variant={copied ? 'success' : 'secondary'}
        size="lg"
        icon={copied ? Check : Copy}
        className="flex-1"
        disabled={disabled}
        onClick={handleCopy}
      >
        {copied ? 'הועתק!' : 'העתק לוואצאפ'}
      </Button>
      <Button
        variant="success"
        size="lg"
        icon={Send}
        className="flex-[2]"
        disabled={disabled}
        onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')}
      >
        שלח בוואצאפ
      </Button>
    </BottomBar>
  )
}
