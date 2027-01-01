import { SETTING_GROUP_CLASS } from '@capi/ui'
import type { CategoryIcon } from '#/api/types.gen'
import { MoneyCard, NameLine } from '#/components/sheets'
import { ColorPalette } from './ColorPalette'
import { IconBadgeField } from './IconBadgeField'

/** What the card sets: a category's or an envelope's look. */
interface Identity {
  name: string
  icon: CategoryIcon | null
  /** Lowercase `#rrggbb`, or a colour of the theme (`var(--chart-1)`). */
  color: string
}

/**
 * How a category or an envelope looks (#1286, #1271, #1707): the panels' card
 * with its badge (a tap changes the icon) and its name, then what changes
 * them: the name typed on its line, the colours. The app's `Identity`.
 */
export function IdentityCard({
  value,
  unnamed,
  placeholder,
  maxLength,
  error,
  onChange,
  onFreeColor,
}: {
  value: Identity
  /** What the card says while there is no name: « Nouvelle catégorie ». */
  unnamed: string
  /** An example of a name. */
  placeholder: string
  maxLength: number
  /** What is wrong with the name. */
  error?: string
  /** What a tap or a key changed: one of the three. */
  onChange: (part: {
    name?: string
    icon?: CategoryIcon
    color?: string
  }) => void
  /** « Autre couleur »: the wheel takes the form's place (`colorWheelPage`). */
  onFreeColor: () => void
}) {
  return (
    <>
      <MoneyCard
        iconField={
          <IconBadgeField
            value={value.icon}
            color={value.color}
            onChange={(icon) => onChange({ icon })}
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
        <div className="px-2 py-3">
          <ColorPalette
            label="Couleur"
            value={value.color}
            onChange={(color) => onChange({ color })}
            onFree={onFreeColor}
          />
        </div>
      </div>
    </>
  )
}
