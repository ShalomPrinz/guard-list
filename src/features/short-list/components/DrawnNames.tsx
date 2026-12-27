import { useRef } from 'react'
import { List } from '../../../shared/ui/ListRow'
import { useDrawMotion } from '../hooks/useDrawMotion'

/** The drawn names in the order they will guard. `draw` is any number that is new after each draw. */
export default function DrawnNames({ names, draw }: { names: string[]; draw: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useDrawMotion(ref, draw, names.length)

  return (
    <div ref={ref} aria-live="polite">
      <List>
        {names.map((name, i) => (
          <li key={i} className="flex min-h-12 items-center overflow-hidden px-4 py-2">
            <span data-drawn-name className="min-w-0 break-words font-medium text-fg">
              {name}
            </span>
          </li>
        ))}
      </List>
    </div>
  )
}
