import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Briefcase, Send, User } from 'lucide-react'
import { useLongPress } from '../hooks/useLongPress'
import {
  canChooseWhatsApp,
  whatsAppIntentUrl,
  whatsAppShareUrl,
  type WhatsAppApp,
} from '../logic/whatsApp'
import Button, { type ButtonSize } from './Button'
import Modal from './Modal'
import { cn } from './cn'

// The sheet rises under the finger, whose leftover hover would make one choice look picked already.
const choiceClass = '[@media(hover:none)]:[&:not(:active)]:bg-surface'

interface Props {
  text: string
  size?: ButtonSize
  disabled?: boolean
  className?: string
}

/** Sends `text` on WhatsApp; on Android a long press asks which WhatsApp app opens. */
export default function WhatsAppButton({ text, size, disabled, className }: Props) {
  const [choosing, setChoosing] = useState(false)
  const canChoose = !disabled && canChooseWhatsApp(navigator.userAgent)
  const { pressing, handlers } = useLongPress(() => setChoosing(true), canChoose)

  // Android opens an app only from a tap, so this runs straight from the click.
  function sendFrom(app: WhatsAppApp) {
    window.open(whatsAppIntentUrl(text, app), '_blank')
    setChoosing(false)
  }

  return (
    <>
      <Button
        variant="success"
        size={size}
        icon={Send}
        className={cn(className, pressing && '!scale-95 duration-500')}
        disabled={disabled}
        aria-haspopup={canChoose ? 'dialog' : undefined}
        onClick={() => window.open(whatsAppShareUrl(text), '_blank')}
        {...handlers}
      >
        שלח בוואצאפ
      </Button>
      {/* In the body: the blur behind a bottom bar would pin the sheet to the bar. */}
      {choosing &&
        createPortal(
          <Modal size="sheet" title="מאיזה וואצאפ לשלוח?" onClose={() => setChoosing(false)}>
            <div className="flex flex-col gap-3">
              <Button
                variant="secondary"
                size="lg"
                icon={User}
                fullWidth
                className={choiceClass}
                autoFocus
                onClick={() => sendFrom('personal')}
              >
                וואצאפ אישי
              </Button>
              <Button
                variant="secondary"
                size="lg"
                icon={Briefcase}
                fullWidth
                className={choiceClass}
                onClick={() => sendFrom('business')}
              >
                וואצאפ עסקי
              </Button>
            </div>
          </Modal>,
          document.body,
        )}
    </>
  )
}
