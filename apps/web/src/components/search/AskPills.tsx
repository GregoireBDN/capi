import { cn } from '@capi/ui'
import { saidBy } from '@capi/shared/conversation'
import type { CapiAsking } from './use-conversation'

/** A few things to ask in one tap, on one line that slides. */
export function AskPills({
  title,
  askings,
  onAsk,
  className,
}: {
  /** The words before the pills (« Plutôt : »). */
  title?: string
  askings: readonly CapiAsking[]
  onAsk: (asking: CapiAsking) => void
  className?: string
}) {
  if (askings.length === 0) return null
  return (
    <div className={cn('flex items-center gap-[8px]', className)}>
      {title && (
        <span className="text-muted-foreground shrink-0 text-[15px]">
          {title}
        </span>
      )}
      {askings.map((asking) => (
        <button
          key={saidBy(asking)}
          type="button"
          onClick={() => onAsk(asking)}
          className="bg-primary/10 text-primary active:bg-primary/20 focus-visible:ring-ring/85 min-h-[44px] shrink-0 rounded-full px-[16px] text-[15px] font-semibold whitespace-nowrap outline-none focus-visible:ring-3 md:hover:bg-primary/15"
        >
          {saidBy(asking)}
        </button>
      ))}
    </div>
  )
}
