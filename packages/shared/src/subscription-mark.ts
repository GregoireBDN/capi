import { brandBySlug, brandForName } from './brand-match'
import type { BrandLogo } from './brand-logos.gen'

/** What a subscription shows in its disc (#1217). */
export type MarkChoice =
  | { kind: 'brand'; brand: BrandLogo }
  | { kind: 'icon'; name: string }
  | { kind: 'monogram' }

/**
 * The mark of an item: the owner's choice (`brand:<slug>`, `icon:<name>`,
 * `monogram`) when it is still known, else automatic: the logo matched from
 * its name, else its initial. `isIcon` says which icon names the app draws.
 */
export function markOf(
  name: string,
  icon: string | null | undefined,
  isIcon: (name: string) => boolean,
): MarkChoice {
  if (icon === 'monogram') return { kind: 'monogram' }
  if (icon?.startsWith('brand:')) {
    const brand = brandBySlug(icon.slice('brand:'.length))
    if (brand) return { kind: 'brand', brand }
  }
  if (icon?.startsWith('icon:')) {
    const glyph = icon.slice('icon:'.length)
    if (isIcon(glyph)) return { kind: 'icon', name: glyph }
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

/**
 * The first suggestions of « Icône »: the initial, the logo found from the
 * name, the category's icon, and the current choice when it is none of them.
 */
export function markSuggestions(
  name: string,
  categoryIcon: string | null,
  current: MarkChoice,
): MarkChoice[] {
  const list: MarkChoice[] = [{ kind: 'monogram' }]
  const found = brandForName(name)
  if (found) list.push({ kind: 'brand', brand: found })
  if (categoryIcon) list.push({ kind: 'icon', name: categoryIcon })
  if (!list.some((choice) => markValue(choice) === markValue(current)))
    list.push(current)
  return list
}
