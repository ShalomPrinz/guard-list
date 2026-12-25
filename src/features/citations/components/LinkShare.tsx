import { useId, useState } from 'react'
import { Check, Copy, Send } from 'lucide-react'
import { toast } from 'react-toastify'
import Button from '../../../shared/ui/Button'
import { COPY_FAILED_MESSAGE } from '../../../shared/ui/ShareBar'
import { whatsAppShareUrl } from '../logic/sharing'

interface Props {
  title: string
  description: string
  url: string
  /** The WhatsApp text, when it is more than the link itself. */
  message?: string
}

/** A link with what it opens, to copy or to send on WhatsApp. */
export default function LinkShare({ title, description, url, message = url }: Props) {
  const titleId = useId()
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast.error(COPY_FAILED_MESSAGE)
    }
  }

  return (
    <section aria-labelledby={titleId}>
      <h3 id={titleId} className="text-base font-semibold text-fg">
        {title}
      </h3>
      <p className="mb-3 mt-1 text-sm text-fg-muted">{description}</p>
      <div className="flex gap-3">
        <Button
          variant={copied ? 'success' : 'secondary'}
          icon={copied ? Check : Copy}
          onClick={() => void copy()}
          className="flex-1"
        >
          {copied ? 'הועתק!' : 'העתק'}
        </Button>
        <Button
          variant="success"
          icon={Send}
          onClick={() => window.open(whatsAppShareUrl(message), '_blank')}
          className="flex-1"
        >
          שלח בוואצאפ
        </Button>
      </div>
    </section>
  )
}
