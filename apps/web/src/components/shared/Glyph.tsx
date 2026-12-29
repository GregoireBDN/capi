import { PHOSPHOR } from '@capi/shared/phosphor.gen'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import type { ComponentType } from 'react'

/**
 * A solid icon of Réglages (#1643): Phosphor « fill », the same paths as the
 * phone app's. Decorative: the name beside it says it.
 */
export function Glyph({
  name,
  className,
}: {
  name: GlyphName
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 256 256"
      fill="currentColor"
      aria-hidden
      className={className}
    >
      <path d={PHOSPHOR[name]} />
    </svg>
  )
}

/** The glyph as an icon component, for what takes one (a page's tile). */
export function glyphIcon(
  name: GlyphName,
): ComponentType<{ className?: string }> {
  return function GlyphIcon({ className }) {
    return <Glyph name={name} className={className} />
  }
}
