import { tickerOf } from '@capi/shared/positions'
import { IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'

/**
 * A share's or a fund's ticker in a round badge (#1955): pale in a list,
 * filled at the head of what is asked about it.
 */
export function TitleBadge({
  title,
  big = false,
}: {
  title: { name: string; ticker: string | null }
  big?: boolean
}) {
  return (
    <IconDisc
      color="var(--primary)"
      tone={big ? 'solid' : 'tint'}
      size={big ? 'hero' : 'lg'}
      className={cn(
        'font-bold tracking-tighter',
        big
          ? 'size-[76px] text-[19px] text-(--primary-foreground)'
          : 'text-[11px]',
      )}
    >
      {tickerOf(title)}
    </IconDisc>
  )
}
