import {
  CATEGORY_ICON_NAMES,
  CATEGORY_ICONS,
  categoryIconComponent as sharedIconComponent,
  IconDisc,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon, CircleHelpIcon, SplitIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { CategoryIcon } from '#/api/types.gen'

// The icons and their names live in `@capi/ui` (`category-icon.tsx`,
// #287), shared by the picker and `CategoryIcon`.
export { CATEGORY_ICONS } from '@capi/ui'

/** Icon keys in the order the picker shows them. */
export const CATEGORY_ICON_KEYS: readonly CategoryIcon[] = CATEGORY_ICON_NAMES

function normalized(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

/** The icons whose French name or key holds the text; all of them for ''. */
export function searchCategoryIcons(query: string): readonly CategoryIcon[] {
  const needle = normalized(query)
  if (!needle) return CATEGORY_ICON_KEYS
  return CATEGORY_ICON_KEYS.filter(
    (icon) =>
      normalized(CATEGORY_ICONS[icon].label).includes(needle) ||
      icon.includes(needle),
  )
}

/** Icon given to a new category until one is chosen. */
export const DEFAULT_CATEGORY_ICON: CategoryIcon = 'tag'

/** The component of a stored icon; a tag when none (or an unknown one). */
export function categoryIconComponent(icon: string | null): LucideIcon {
  return sharedIconComponent(icon)
}

type AvatarCategory = { color: string | null; icon: string | null }

interface CategoryAvatarProps {
  /** The category, `'split'` for a transaction split between several, or null. */
  category: AvatarCategory | 'split' | null
  selected?: boolean
  /** Adds the warning dot of a transaction to review. */
  review?: boolean
  className?: string
}

/**
 * Round icon of a category, tinted with its colour (`color-mix`, readable in
 * both themes). A check replaces it when the row is selected.
 */
export function CategoryAvatar({
  category,
  selected = false,
  review = false,
  className,
}: CategoryAvatarProps) {
  const Icon = selected
    ? CheckIcon
    : category === 'split'
      ? SplitIcon
      : category === null
        ? CircleHelpIcon
        : categoryIconComponent(category.icon)
  const color =
    category !== null && category !== 'split' ? category.color : null
  return (
    <IconDisc
      color={selected ? null : color}
      tone="tint"
      className={cn(
        'relative size-7 [&_svg]:size-[0.85rem]',
        selected && 'bg-primary text-primary-foreground',
        className,
      )}
    >
      <Icon />
      {review && !selected && (
        <span className="bg-warning ring-background absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2" />
      )}
    </IconDisc>
  )
}
