import { cn } from '@capi/ui'

/**
 * Where a read of everything stands (#1478): one segment per step, filled
 * up to the one shown. Said in words to screen readers only.
 */
export function RunSteps({ at, total }: { at: number; total: number }) {
  if (total < 2) return null
  return (
    <div
      role="img"
      aria-label={`Étape ${at} sur ${total}`}
      className="flex gap-1.5"
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn(
            'h-1.5 flex-1 rounded-full transition-colors duration-200',
            index < at ? 'bg-primary' : 'bg-muted',
          )}
        />
      ))}
    </div>
  )
}
