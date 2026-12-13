interface Props {
  hasOutput: boolean
  copied: boolean
  onCopy: () => void
  onWhatsApp: () => void
}

export default function ShareButtons({ hasOutput, copied, onCopy, onWhatsApp }: Props) {
  return (
    <div className="mb-3 flex gap-3">
      <button
        onClick={onCopy}
        disabled={!hasOutput}
        className={`flex-1 rounded-2xl py-3 text-sm font-semibold transition-colors disabled:opacity-40 ${
          copied
            ? 'bg-green-700 text-white'
            : 'bg-gray-200 text-gray-900 active:bg-gray-300 dark:bg-gray-700 dark:text-gray-100 dark:active:bg-gray-600'
        }`}
      >
        {copied ? '✓ הועתק!' : '📋 העתק לווטסאפ'}
      </button>
      <button
        onClick={onWhatsApp}
        disabled={!hasOutput}
        className="flex-1 rounded-2xl bg-green-600 py-3 text-sm font-semibold text-white active:bg-green-700 disabled:opacity-40"
      >
        📤 שלח בווטסאפ
      </button>
    </div>
  )
}
