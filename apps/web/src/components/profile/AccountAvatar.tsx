import { initials } from '@capi/shared/initials'
import { cn } from '@capi/ui'
import { useAccountPhoto } from './account-photo'

const SIZES = {
  sm: 'size-[44px] text-[15px]',
  lg: 'size-[56px] text-[20px]',
  xl: 'size-20 text-2xl',
} as const

/**
 * The signed-in user's disc: their photo when they have one (#1580), else
 * their initials on the primary colour. 44px (the header's button), 56px
 * (the account card) or the big disc of Réglages › Compte. `photo` shows
 * another picture than the saved one (`null`: none).
 */
export function AccountAvatar({
  name,
  size,
  photo,
}: {
  name: string
  size: keyof typeof SIZES
  photo?: string | null
}) {
  const saved = useAccountPhoto()
  const shown = photo === undefined ? saved : photo
  if (shown) {
    return (
      <span
        aria-hidden
        className={cn(
          'bg-muted flex shrink-0 overflow-hidden rounded-full',
          SIZES[size],
        )}
      >
        <img src={shown} alt="" className="size-full object-cover" />
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        // The capitals trimmed to their own height, so they sit on the
        // disc's centre, not the font's line box (#434).
        'bg-primary text-primary-foreground flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        SIZES[size],
      )}
    >
      <span className="cap-trim block">{initials(name)}</span>
    </span>
  )
}
