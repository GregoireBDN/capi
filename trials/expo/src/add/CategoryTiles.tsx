import { View } from 'react-native'
import { categoryIcon } from '../lib/icons'
import { mix, useTheme } from '../lib/theme'
import { Disc } from '../ui/Disc'
import { Press } from '../ui/Press'
import { T } from '../ui/T'
import type { Shortcut } from './draft'

const DISC = 54

/** Categories as discs, four a line. */
export function CategoryTiles({
  shortcuts,
  isChosen,
  waiting,
  missing,
  onPick,
}: {
  shortcuts: Shortcut[]
  isChosen: (shortcut: Shortcut) => boolean
  /** None chosen yet: a faint ring on each. */
  waiting: boolean
  missing: boolean
  onPick: (shortcut: Shortcut) => void
}) {
  const theme = useTheme()
  const ring = missing ? theme.destructive : theme.primary
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
      {shortcuts.map((shortcut) => {
        const { label, category } = shortcut
        const chosen = isChosen(shortcut)
        return (
          <Press
            key={`${category.id}-${label}`}
            sink={0.9}
            onPress={() => onPick(shortcut)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            style={{ width: '25%', alignItems: 'center', gap: 6 }}
          >
            <Disc
              icon={categoryIcon(category.icon)}
              color={category.color}
              base={theme.dark ? theme.panel : theme.card}
              size={DISC}
              style={{
                borderWidth: chosen ? 3 : 2,
                borderColor: chosen
                  ? theme.primary
                  : waiting
                    ? mix(ring, theme.panel, missing ? 0.6 : 0.28)
                    : 'transparent',
              }}
            />
            <T
              size={13}
              weight={chosen ? 600 : 400}
              numberOfLines={2}
              style={{
                textAlign: 'center',
                paddingHorizontal: 2,
                minHeight: 32,
              }}
            >
              {label ?? category.name}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
