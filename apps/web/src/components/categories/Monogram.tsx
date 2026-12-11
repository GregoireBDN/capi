import { cn } from '@capi/ui'

/** Colour of an item without a category. */
export const NO_CATEGORY = 'var(--muted-foreground)'

/**
 * The first letter of a recurring item's name on its category's colour
 * (#545, the owner's « A · Barres »; also the shared charges on a person's page): what tells the rows, the upcoming
 * debits and the suggestions apart at a glance, without a logo service
 * (nothing leaves the server).
 */
export function Monogram({
  item,
  size = 'md',
}: {
  item: { name: string; categoryColor: string | null }
  size?: 'sm' | 'md'
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="monogram"
      className={cn(
        'grid shrink-0 place-items-center rounded-full leading-none font-semibold text-white',
        size === 'sm' ? 'size-5 text-[0.55rem]' : 'size-7 text-xs',
      )}
      style={{ backgroundColor: item.categoryColor ?? NO_CATEGORY }}
    >
      {item.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}
