import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'

/** Categories offered first, in « Les plus utilisées » (#279). */
const USUAL_SLUGS: Record<RecurringItemDto['direction'], readonly string[]> = {
  debit: [
    'leisure',
    'sport',
    'digital',
    'telecom',
    'insurance',
    'energy',
    'rent',
  ],
  credit: ['salary', 'benefits'],
}

/** The usual categories of the item's direction, shown first (#279). */
export function usualCategoryIds(
  categories: readonly CategoryDto[],
  direction: RecurringItemDto['direction'],
): string[] {
  return USUAL_SLUGS[direction].flatMap((slug) =>
    categories
      .filter((category) => category.slug === slug)
      .map((category) => category.id),
  )
}
