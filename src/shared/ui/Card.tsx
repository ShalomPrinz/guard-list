import { forwardRef, type HTMLAttributes } from 'react'
import { cn } from './cn'

const Card = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement>>(function Card(
  { className, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cn('rounded-2xl border border-line bg-surface p-4 shadow-sm', className)}
      {...rest}
    />
  )
})

export default Card
