import { useEffect, useId, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CircleCheck, Send } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Field, { inputClass } from '../../../shared/ui/Field'
import Screen from '../../../shared/ui/Screen'
import { cn } from '../../../shared/ui/cn'
import { SERVER_UNREACHABLE_MESSAGE } from '../logic/sharing'

/** A weak signal may never answer. */
const SEND_TIMEOUT_MS = 10_000

const errorNote = 'animate-fadein text-sm font-medium text-danger-text'

export default function GuestCitationsScreen() {
  const { username } = useParams<{ username: string }>()
  const [text, setText] = useState('')
  const [author, setAuthor] = useState('')
  const textId = useId()
  const [status, setStatus] = useState<
    'idle' | 'submitting' | 'success' | 'rateLimit' | 'validation' | 'error' | 'unreachable'
  >('idle')

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim() || !author.trim()) {
      setStatus('validation')
      return
    }
    setStatus('submitting')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS)
    try {
      const res = await fetch('/api/kv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'guestSubmit',
          targetUsername: username,
          text: text.trim(),
          author: author.trim(),
        }),
        signal: controller.signal,
      })
      if (res.status === 429) {
        setStatus('rateLimit')
        return
      }
      if (!res.ok) {
        setStatus('error')
        return
      }
      setStatus('success')
      setText('')
      setAuthor('')
    } catch {
      setStatus('unreachable')
    } finally {
      clearTimeout(timer)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <Screen>
        <h1 className="mb-6 text-xl font-bold text-fg">הוסף ציטוט לאוסף של {username}</h1>

        <form onSubmit={handleSubmit} className="flex grow flex-col gap-4">
          <div className="flex max-h-80 grow flex-col gap-1.5">
            <label htmlFor={textId} className="text-sm font-medium text-fg">
              טקסט הציטוט
            </label>
            <textarea
              id={textId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="כתוב את הציטוט כאן..."
              rows={4}
              className={cn(inputClass, 'min-h-[8rem] grow resize-none py-2.5')}
            />
          </div>

          <Field
            label="מחבר"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="שם המחבר..."
          />

          {status === 'validation' && (
            <p role="alert" className={errorNote}>
              נדרש טקסט וכותב
            </p>
          )}
          {status === 'rateLimit' && (
            <p role="alert" className={errorNote}>
              יותר מדי שליחות — נסה שוב בעוד דקה
            </p>
          )}
          {status === 'error' && (
            <p role="alert" className={errorNote}>
              שגיאה בשליחה — נסה שוב
            </p>
          )}
          {status === 'unreachable' && (
            <p role="alert" className={errorNote}>
              {SERVER_UNREACHABLE_MESSAGE}
            </p>
          )}
          {status === 'success' && (
            <p
              role="status"
              className="animate-fadein flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm font-medium text-success-text"
            >
              <CircleCheck aria-hidden className="h-5 w-5 shrink-0" />
              הציטוט נשלח בהצלחה!
            </p>
          )}

          <Button
            type="submit"
            size="lg"
            icon={Send}
            fullWidth
            loading={status === 'submitting'}
            className="mt-auto"
          >
            {status === 'submitting' ? 'שולח...' : 'שלח ציטוט'}
          </Button>
        </form>
      </Screen>
    </div>
  )
}
