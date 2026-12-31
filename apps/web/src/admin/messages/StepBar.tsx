import { cn } from '@capi/ui'
import type { MessageStep } from '../paths'
import { PARTS, partOf } from './steps'

/** Where one is among the three questions; one gone by opens at a tap. */
export function StepBar({
  step,
  onStep,
}: {
  step: MessageStep
  onStep: (step: MessageStep) => void
}) {
  const now = partOf(step)
  return (
    <ol className="flex gap-2">
      {PARTS.map((part, i) => (
        <li key={part.step} className="min-w-0 flex-1">
          <button
            type="button"
            disabled={i >= now}
            aria-current={i === now ? 'step' : undefined}
            onClick={() => onStep(part.step)}
            className={cn(
              'focus-visible:ring-ring/50 flex min-h-11 w-full flex-col justify-center gap-1.5 rounded-lg px-0.5 text-left text-sm font-semibold outline-none focus-visible:ring-[3px]',
              i === now ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'h-1.5 w-full rounded-full',
                i <= now ? 'bg-primary' : 'bg-foreground/12',
              )}
            />
            {part.name}
          </button>
        </li>
      ))}
    </ol>
  )
}
