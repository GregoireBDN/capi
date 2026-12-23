import { View } from 'react-native'
import { typedCents } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { CategoryDto } from '#/api/types.gen'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import type { Draft } from './draft'

/** What the first step chose, on top of the next ones. */
export function Recap({
  draft,
  category,
}: {
  draft: Draft
  category: CategoryDto | undefined
}) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingBottom: 6 }}>
      <T size={34} weight={700} tabular>
        {formatCents(-(typedCents(draft.amount) ?? 0))}
      </T>
      {category && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Disc
            icon={categoryIcon(category.icon)}
            color={category.color}
            base={theme.dark ? theme.panel : theme.card}
            size={26}
          />
          <T
            size={17}
            color={theme.panelMuted}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {[category.name, draft.label].filter(Boolean).join(' · ')}
          </T>
        </View>
      )}
    </View>
  )
}
