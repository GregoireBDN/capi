import { View } from 'react-native'
import { amountText } from '@capi/shared/amount-text'
import { formatCents } from '@capi/shared/money'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import type { Draft } from './draft'
import type { Entry } from './entry'

/** What the first step chose, on top of the next ones. */
export function Recap({ draft, entry }: { draft: Draft; entry: Entry }) {
  const theme = useTheme()
  const { category, cents, payer } = entry
  const words = [
    category?.name ?? (draft.picked ? 'Sans catégorie' : null),
    draft.label.trim(),
    payer && `${payer.name} a payé`,
  ].filter(Boolean)
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingBottom: 6 }}>
      <T size={34} weight={700} tabular>
        {entry.transfer
          ? formatCents(cents)
          : amountText(draft.direction === 'in' ? cents : -cents)}
      </T>
      {words.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {category && (
            <Disc
              icon={categoryIcon(category.icon)}
              color={category.color}
              base={theme.dark ? theme.panel : theme.card}
              size={26}
            />
          )}
          <T
            size={17}
            color={theme.panelMuted}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {words.join(' · ')}
          </T>
        </View>
      )}
    </View>
  )
}
