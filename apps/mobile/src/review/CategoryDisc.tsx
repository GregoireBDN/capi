import { CircleHelp } from 'lucide-react-native'
import type { ReportCategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { Disc } from '#/ui/Disc'

/** A report's category as a disc, a question mark for the uncategorized. */
export function CategoryDisc({
  category,
  size,
}: {
  category: ReportCategoryDto
  size?: number
}) {
  return (
    <Disc
      icon={category.categoryId ? categoryIcon(category.icon) : CircleHelp}
      color={category.color}
      size={size}
    />
  )
}
