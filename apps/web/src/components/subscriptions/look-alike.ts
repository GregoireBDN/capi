import { SECTION_COLORS } from './SectionChoice'

/** The look-alike's category colour, pale, behind its name. */
export function lookAlikeTint(item: { categoryColor: string | null }) {
  return `color-mix(in oklch, ${item.categoryColor ?? SECTION_COLORS.subscription} 16%, var(--card))`
}
