import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'

export const NAME_MAX = 255
export const NOTES_MAX = 1000

export interface RecurringEditorProps {
  item: RecurringItemDto | null
  onOpenChange: (open: boolean) => void
  /** Opened straight on « Partager » (a person's page, #1879): it closes from there. */
  sharing?: boolean
  categories: readonly CategoryDto[]
  today: string
  /** Opens « Résilier » (or the end date of a cancelled item) for `item`. */
  onEnd: (item: RecurringItemDto) => void
  /** Opens « Changer d'offre » for `item` (#914). */
  onChangePlan?: (item: RecurringItemDto) => void
}
