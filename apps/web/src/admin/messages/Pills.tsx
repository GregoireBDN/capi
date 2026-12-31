import { cn } from '@capi/ui'

export interface Pill<T extends string> {
  id: T
  label: string
}

/** One choice among a few, side by side: white, the chosen one in the blue. */
export function Pills<T extends string>({
  name,
  pills,
  value,
  onPick,
}: {
  name: string
  pills: readonly Pill<T>[]
  value: T
  onPick: (id: T) => void
}) {
  return (
    <div className="space-y-1.5">
      <p className="px-1 font-semibold">{name}</p>
      <div
        role="radiogroup"
        aria-label={name}
        className="grid grid-cols-2 gap-2 @min-[34rem]:auto-cols-fr @min-[34rem]:grid-flow-col @min-[34rem]:grid-cols-none"
      >
        {pills.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === value}
            onClick={() => onPick(id)}
            className={cn(
              'focus-visible:ring-ring/50 rounded-control min-h-11 min-w-0 px-2 text-sm leading-tight font-semibold outline-none focus-visible:ring-[3px]',
              id === value
                ? 'bg-primary text-primary-foreground shadow-glass-sm'
                : 'card-surface',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
