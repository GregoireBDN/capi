import { titleLetter, titleLogo } from '@capi/shared/title-logos'
import type { TitleLogo } from '@capi/shared/title-logos'
import { IconDisc, Picture } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { MoneyBadge } from '#/components/sheets'

const fileOf = ({ from, slug }: TitleLogo) =>
  from === 'mark'
    ? `/titles/${slug}.svg`
    : `/${from === 'bank' ? 'banks' : 'titles'}/${slug}.png`

const SIZES = {
  md: 'size-[44px] rounded-[12px]',
  lg: 'size-[56px] rounded-[16px]',
  /** Fills the badge of a money panel. */
  fill: 'size-full rounded-[inherit]',
} as const

/**
 * A share's or a fund's logo on its tile, as a bank's (#1955): the logos
 * are made for white, in both themes. Without one, or when it does not
 * come, its first letter on pale blue.
 */
export function TitleBadge({
  title,
  size = 'md',
  className,
}: {
  title: { isin: string; name: string }
  size?: keyof typeof SIZES
  className?: string
}) {
  const logo = titleLogo(title)
  const letter = (
    <IconDisc
      color="var(--primary)"
      tone="tint"
      monogram={titleLetter(title.name)}
      // Large, it stands on a panel as pale as its tint: white, as a logo.
      // Its blue is the page's, not the white it is on the welcome's blue.
      style={
        size === 'md'
          ? undefined
          : {
              color: 'var(--w-blue, var(--primary))',
              backgroundColor: '#fff',
            }
      }
      className={cn(
        SIZES[size],
        size === 'md' ? 'text-[18px]' : 'border border-black/10 text-[24px]',
        className,
      )}
    />
  )
  if (!logo) return letter
  return (
    <Picture
      src={fileOf(logo)}
      aria-hidden
      className={cn(
        'shrink-0 border border-black/10 bg-white object-cover',
        SIZES[size],
        className,
      )}
      fallback={letter}
    />
  )
}

/** The same at the top of a money panel. */
export const titleBadge = (title: {
  isin: string
  name: string
}): MoneyBadge => ({
  color: 'var(--card)',
  children: <TitleBadge title={title} size="fill" />,
})
