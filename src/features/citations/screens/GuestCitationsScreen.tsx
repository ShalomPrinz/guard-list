import { useEffect, useId, useState } from 'react'
import { useParams } from 'react-router-dom'
import { CircleCheck, Send } from 'lucide-react'
import Button from '../../../shared/ui/Button'
import Card from '../../../shared/ui/Card'
import Field, { inputClass } from '../../../shared/ui/Field'
import { cn } from '../../../shared/ui/cn'

const errorNote = 'animate-fadein text-sm font-medium text-danger-text'

export default function GuestCitationsScreen() {
  const { username } = useParams<{ username: string }>()
  const [text, setText] = useState('')
  const [author, setAuthor] = useState('')
  const textId = useId()
  const [status, setStatus] = useState<
    'idle' | 'submitting' | 'success' | 'rateLimit' | 'validation' | 'error'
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
      setStatus('error')
    }
  }

  return (
    <div className="fixed inset-0 overflow-y-auto bg-canvas" dir="rtl">
      <div className="animate-fadein mx-auto max-w-md px-4 py-10">
        <h1 className="mb-6 text-xl font-bold text-fg">הוסף ציטוט לאוסף של {username}</h1>

        <Card>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={textId} className="text-sm font-medium text-fg">
                טקסט הציטוט
              </label>
              <textarea
                id={textId}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="כתוב את הציטוט כאן..."
                rows={4}
                className={cn(inputClass, 'resize-none py-2.5')}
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
            {status === 'success' && (
              <p
                role="status"
                className="animate-fadein flex items-center gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm font-medium text-success-text"
              >
                <CircleCheck aria-hidden className="h-5 w-5 shrink-0" />
                הציטוט נשלח בהצלחה!
              </p>
            )}

            <Button type="submit" size="lg" icon={Send} fullWidth loading={status === 'submitting'}>
              {status === 'submitting' ? 'שולח...' : 'שלח ציטוט'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
