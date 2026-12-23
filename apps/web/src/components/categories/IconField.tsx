import { IconDisc } from '@capi/ui'
import { useState } from 'react'
import type { CategoryIcon } from '#/api/types.gen'
import {
  CATEGORY_ICONS,
  categoryIconComponent,
  searchCategoryIcons,
} from './category-icons'
import { IconChoiceRow, IconChoiceSheet } from './IconChoiceSheet'

/**
 * « Icône » of a category, an envelope or a budget line (#1260): one row
 * showing the icon, opening the searchable grid.
 */
export function IconField({
  value,
  onChange,
  color,
  label = 'Icône',
  disabled,
}: {
  value: CategoryIcon | null
  onChange: (icon: CategoryIcon) => void
  /** Colour of what the icon stands for. */
  color: string
  /** Accessible name, e.g. "Icône de Courses". */
  label?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const mark = (icon: CategoryIcon | null) => {
    const Glyph = categoryIconComponent(icon)
    return (
      <IconDisc color={color} size="lg">
        <Glyph aria-hidden />
      </IconDisc>
    )
  }
  return (
    <>
      <IconChoiceRow
        mark={mark(value)}
        label={value ? `${label} : ${CATEGORY_ICONS[value].label}` : label}
        disabled={disabled}
        onClick={() => setOpen(true)}
      />
      <IconChoiceSheet
        open={open}
        onOpenChange={setOpen}
        mark={mark(value)}
        description={label}
        search={{
          label: 'Chercher une icône',
          placeholder: 'Chercher',
          empty: 'Aucune icône',
        }}
        sections={(query) => [
          {
            choices: searchCategoryIcons(query).map((icon) => ({
              key: icon,
              label: CATEGORY_ICONS[icon].label,
              mark: mark(icon),
              selected: icon === value,
              onPick: () => onChange(icon),
            })),
          },
        ]}
      />
    </>
  )
}
