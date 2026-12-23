import { IconDisc, categoryIconComponent, isCategoryIconName } from '@capi/ui'
import type { IconDiscSize } from '@capi/ui'
import { brandBySlug, brandForName, brandLogoUrl } from './brand-match'
import type { BrandLogo } from './brand-logos.gen'

/** What a subscription shows in its disc (#1217). */
export type MarkChoice =
  | { kind: 'brand'; brand: BrandLogo }
  | { kind: 'icon'; name: string }
  | { kind: 'monogram' }

/**
 * The mark of an item: the owner's choice (`brand:<slug>`, `icon:<name>`,
 * `monogram`) when it is still known, else automatic: the logo matched from
 * its name, else its initial.
 */
export function markOf(
  name: string,
  icon: string | null | undefined,
): MarkChoice {
  if (icon === 'monogram') return { kind: 'monogram' }
  if (icon?.startsWith('brand:')) {
    const brand = brandBySlug(icon.slice('brand:'.length))
    if (brand) return { kind: 'brand', brand }
  }
  if (icon?.startsWith('icon:')) {
    const glyph = icon.slice('icon:'.length)
    if (isCategoryIconName(glyph)) return { kind: 'icon', name: glyph }
  }
  const matched = brandForName(name)
  return matched ? { kind: 'brand', brand: matched } : { kind: 'monogram' }
}

/** The stored value of a choice (`brand:netflix`…). */
export function markValue(choice: MarkChoice): string {
  if (choice.kind === 'brand') return `brand:${choice.brand.slug}`
  if (choice.kind === 'icon') return `icon:${choice.name}`
  return 'monogram'
}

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
  const mark = choice ?? markOf(name, icon)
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
