/**
 * Categories offered by a picker: archived ones are hidden, except the one
 * currently selected so an existing value still shows.
 */
export function pickableCategories<
  T extends { id: string; archivedAt: string | null },
>(categories: readonly T[], selectedId?: string | null): T[] {
  return categories.filter(
    (category) => !category.archivedAt || category.id === selectedId,
  )
}
