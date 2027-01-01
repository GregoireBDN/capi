import { View } from 'react-native'
import { MoneyCard } from '#/amount/MoneyCard'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { NameRow } from '#/ui/SettingRow'
import { Swatches } from './Colors'

/**
 * How an envelope or a category looks (#1260, #1707): the panels' card with
 * its badge and its name, then what changes them: the name typed in its
 * line, the colours. A tap on the badge turns to the icons, one on the
 * rainbow to the wheel.
 */
export function Identity({
  icon,
  color,
  name,
  unnamed,
  placeholder,
  maxLength,
  onName,
  onIcon,
  onColor,
  onFreeColor,
}: {
  icon: string
  color: string
  name: string
  /** What the card says while there is no name: « Nouvelle catégorie ». */
  unnamed: string
  /** An example of a name. */
  placeholder: string
  maxLength: number
  onName: (name: string) => void
  onIcon: () => void
  onColor: (color: string) => void
  /** « Autre couleur »: the wheel, a page of the panel. */
  onFreeColor: () => void
}) {
  const theme = useTheme()
  return (
    <>
      <MoneyCard
        badge={{ icon: categoryIcon(icon), color }}
        name={name.trim() || unnamed}
        onIcon={onIcon}
      />
      <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
        <NameRow
          color={theme.primary}
          value={name}
          placeholder={placeholder}
          maxLength={maxLength}
          onChange={onName}
        />
        <View style={{ paddingVertical: 8 }}>
          <Swatches value={color} onChange={onColor} onFree={onFreeColor} />
        </View>
      </Card>
    </>
  )
}
