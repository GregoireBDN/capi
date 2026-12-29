import { mainCategories } from '@capi/shared/statement-preview'
import { ChevronDown, ChevronRight, CircleDashed } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import type { ImportPreviewRowDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { LineProps } from './PreviewLines'

const DISC = 38
/** The ring of the card's colour that parts two discs. */
const RING = 3
/** A phone this narrow has room for three discs. */
const NARROW = 360

/**
 * « Nouvelles » (#1649), the web's own: the main categories' discs, how many
 * operations the statement adds, and › to see them by day.
 */
export function NewsCard({
  rows,
  line: { categories, choices },
  open,
  onToggle,
}: {
  rows: ImportPreviewRowDto[]
  line: LineProps
  open: boolean
  onToggle: () => void
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const Mark = open ? ChevronDown : ChevronRight
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Nouvelles, ${rows.length}`}
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      style={{
        minHeight: 72,
        gap: narrow ? 9 : 12,
        paddingVertical: 14,
        paddingHorizontal: narrow ? 13 : 16,
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: radii.card,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View style={{ flexDirection: 'row', margin: -RING }}>
        {mainCategories(rows, choices, narrow ? 3 : 4).map((id, index) => {
          const category = categories.find((one) => one.id === id)
          return (
            <View
              key={index}
              style={{
                padding: RING,
                marginLeft: index > 0 ? -RING * 2 - 12 : 0,
                borderRadius: DISC / 2 + RING,
                backgroundColor: theme.card,
              }}
            >
              <Disc
                icon={category ? categoryIcon(category.icon) : CircleDashed}
                color={category?.color ?? theme.amber}
                size={DISC}
              />
            </View>
          )
        })}
      </View>
      <T
        size={narrow ? 17.5 : 19}
        weight={600}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flex: 1 }}
      >
        Nouvelles
      </T>
      <T size={27} weight="figure" maxFontSizeMultiplier={TIGHT_TEXT}>
        {rows.length}
      </T>
      <Mark size={20} color={theme.muted} />
    </Press>
  )
}
