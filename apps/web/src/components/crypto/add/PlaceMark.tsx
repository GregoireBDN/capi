import { bankLogo } from '@capi/shared/bank-logos'
import { guideInk } from '@capi/shared/bank-guides'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { Picture } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'

/**
 * The logo of a platform or a wallet, one of those Capi carries itself
 * (never fetched from it), else its initials on its colour.
 */
export function PlaceMark({
  place,
  className = 'size-[40px] rounded-[12px]',
}: {
  place: CryptoPlace
  /** Its size and its corners. */
  className?: string
}) {
  const bank = place.logo ? null : bankLogo(place.name)
  const src = place.logo
    ? `/crypto-places/${place.logo}.png`
    : bank && `/banks/${bank}.png`
  const initials = (
    <span
      className="grid size-full place-items-center text-[16px] leading-none font-semibold"
      style={{ background: place.color, color: guideInk(place.color) }}
    >
      {place.initials}
    </span>
  )
  return (
    <span
      aria-hidden
      className={cn(
        'ring-foreground/10 grid shrink-0 place-items-center overflow-hidden ring-1',
        src && 'bg-white',
        className,
      )}
    >
      {src ? (
        <Picture src={src} className="size-full" fallback={initials} />
      ) : (
        initials
      )}
    </span>
  )
}
