import { IconDisc, categoryIconComponent, isCategoryIconName } from '@capi/ui'
import type { IconDiscSize } from '@capi/ui'
import { brandLogoUrl } from '@capi/shared/brand-match'
import type { BrandLogo } from '@capi/shared/brand-logos.gen'
import { markOf } from '@capi/shared/subscription-mark'
import type { MarkChoice } from '@capi/shared/subscription-mark'

/** A brand's one-colour mark, painted in the text colour (white on a disc). */
function BrandGlyph({ brand }: { brand: BrandLogo }) {
  const url = `url(${brandLogoUrl(brand)})`
  return (
    <span
      data-slot="brand-glyph"
      data-brand={brand.slug}
      aria-hidden
      className="block size-[52%] bg-current [mask-position:center] [mask-repeat:no-repeat] [mask-size:contain]"
      style={{ maskImage: url, WebkitMaskImage: url }}
    />
  )
}

/**
 * SubscriptionMark
 * A subscription's disc (#1217): its brand's logo, a category icon or its
 * initial, white on its section's colour. The logos are served by the app
 * itself (`public/brands/`), never fetched from a third party.
 */
export function SubscriptionMark({
  name,
  icon,
  color,
  size = 'lg',
  choice,
  onFill = false,
}: {
  name: string
  /** The owner's stored choice; null or absent is automatic. */
  icon?: string | null
  color: string
  size?: IconDiscSize
  /** A choice to show instead of the stored one (the « Icône » sheet). */
  choice?: MarkChoice
  /** On a card of that colour (#1253): the colours swapped, a white disc. */
  onFill?: boolean
}) {
  const style = onFill
    ? {
        backgroundColor: 'white',
        color: `color-mix(in oklab, ${color} 80%, black)`,
      }
    : undefined
  const mark = choice ?? markOf(name, icon, isCategoryIconName)
  if (mark.kind === 'monogram') {
    return <IconDisc color={color} monogram={name} size={size} style={style} />
  }
  if (mark.kind === 'brand') {
    return (
      <IconDisc color={color} size={size} style={style} data-mark="brand">
        <BrandGlyph brand={mark.brand} />
      </IconDisc>
    )
  }
  const Glyph = categoryIconComponent(mark.name)
  return (
    <IconDisc color={color} size={size} style={style} data-mark="icon">
      <Glyph aria-hidden />
    </IconDisc>
  )
}
