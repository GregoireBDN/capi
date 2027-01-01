import { Palette } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { colorName } from '@capi/shared/color-wheel'
import { MoneyCard } from '#/amount/MoneyCard'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { NameRow, ValueRow } from '#/ui/SettingRow'

/**
 * How an envelope or a category looks (#1260, #1707): the panels' card with
 * its badge and its name, then a line each for what changes them: the name,
 * typed there, and the colour. A tap on the badge turns to the icons, one on
 * « Couleur » to the colours, pages of the same panel.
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
  children,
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
  /** Without it the colour is not a choice: an envelope's. */
  onColor?: () => void
  /** More lines of the same card. */
  children?: ReactNode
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
        {onColor && (
          <ValueRow
            icon={Palette}
            color={color}
            label="Couleur"
            value={colorName(color)}
            onPress={onColor}
          />
        )}
        {children}
      </Card>
    </>
  )
}
