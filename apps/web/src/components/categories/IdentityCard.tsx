import { SETTING_GROUP_CLASS, SettingRow } from '@capi/ui'
import { PaletteIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { colorName } from '@capi/shared/color-wheel'
import type { FlagIconKey } from '@capi/shared/flags'
import type { CategoryIcon } from '#/api/types.gen'
import { MoneyCard, NameLine } from '#/components/sheets'
import { IconBadgeField } from './IconBadgeField'

/** What the card sets: a category's or an envelope's look. */
interface Identity {
  name: string
  icon: CategoryIcon | FlagIconKey | null
  /** Lowercase `#rrggbb`, or a colour of the theme (`var(--chart-1)`). */
  color: string
}

/**
 * How a category or an envelope looks (#1286, #1271, #1707): the panels' card
 * with its badge (a tap changes the icon) and its name, then a line each for
 * what changes them: the name, typed there, and the colour, which opens its
 * page (`colorPages`). The app's `Identity`.
 */
export function IdentityCard({
  value,
  unnamed,
  placeholder,
  maxLength,
  error,
  onChange,
  onFlag,
  onColor,
  children,
}: {
  value: Identity
  /** What the card says while there is no name: « Nouvelle catégorie ». */
  unnamed: string
  /** An example of a name. */
  placeholder: string
  maxLength: number
  /** What is wrong with the name. */
  error?: string
  /** What a tap or a key changed: one of the two. */
  onChange: (part: { name?: string; icon?: CategoryIcon }) => void
  /** An envelope's badge may be a country's flag. */
  onFlag?: (icon: FlagIconKey) => void
  /** « Couleur »; without it the colour is not a choice (an envelope's). */
  onColor?: () => void
  /** More lines of the same card. */
  children?: ReactNode
}) {
  return (
    <>
      <MoneyCard
        iconField={
          <IconBadgeField
            value={value.icon}
            color={value.color}
            onChange={(icon) => onChange({ icon })}
            onFlag={onFlag}
          />
        }
        name={value.name.trim() || unnamed}
      />
      <div className={SETTING_GROUP_CLASS}>
        <NameLine
          value={value.name}
          placeholder={placeholder}
          maxLength={maxLength}
          error={error}
          onChange={(name) => onChange({ name })}
        />
        {onColor && (
          <SettingRow
            icon={PaletteIcon}
            color={value.color}
            label="Couleur"
            value={colorName(value.color)}
            onClick={onColor}
          />
        )}
        {children}
      </div>
    </>
  )
}
