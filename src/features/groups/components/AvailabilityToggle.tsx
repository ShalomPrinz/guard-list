interface Props {
  status: 'base' | 'home'
  onChange: (status: 'base' | 'home') => void
}

export default function AvailabilityToggle({ status, onChange }: Props) {
  return (
    <button
      onClick={() => onChange(status === 'base' ? 'home' : 'base')}
      type="button"
      className={`min-h-11 min-w-14 shrink-0 rounded-lg px-3 text-sm font-semibold transition-colors duration-150 active:opacity-70 ${
        status === 'base'
          ? 'bg-accent-soft text-accent-text ring-1 ring-inset ring-accent/20'
          : 'bg-surface-muted text-fg-muted ring-1 ring-inset ring-line'
      }`}
    >
      {status === 'base' ? 'בסיס' : 'בית'}
    </button>
  )
}
