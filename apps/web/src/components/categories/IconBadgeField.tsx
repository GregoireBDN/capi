import { cn, IconDisc } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import type { CategoryIcon } from '#/api/types.gen'
import { EDGE_BADGE } from '#/components/sheets'
import {
  CATEGORY_ICONS,
  categoryIconComponent,
  searchCategoryIcons,
} from './category-icons'
import { IconChoiceSheet } from './IconChoiceSheet'

/**
 * The icon of a category, an envelope or a budget line (#1260): the badge of
 * its `MoneyCard` itself (`iconField`), with a pencil, opens the searchable
 * grid. No « Icône » row beside it (the owner, 2026-12-23).
 */
export function IconBadgeField({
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
  const Current = categoryIconComponent(value)
  const mark = (icon: CategoryIcon) => {
    const Glyph = categoryIconComponent(icon)
    return (
      <IconDisc color={color} size="lg">
        <Glyph aria-hidden />
      </IconDisc>
    )
  }
  return (
    <>
      <button
        type="button"
        aria-label={value ? `${label} : ${CATEGORY_ICONS[value].label}` : label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          EDGE_BADGE,
          'z-10 rounded-full transition-transform active:scale-[0.97]',
          'focus-visible:outline-ring/50 outline-none focus-visible:outline-[3px] disabled:opacity-50',
        )}
      >
        <IconDisc color={color} size="hero">
          <Current aria-hidden strokeWidth={1.9} />
        </IconDisc>
        <span
          aria-hidden
          className="bg-primary text-primary-foreground absolute -right-[7px] -bottom-[5px] grid size-[30px] place-items-center rounded-full shadow-[0_0_0_3px_var(--card)]"
        >
          <PencilIcon className="size-[15px]" strokeWidth={2.2} />
        </span>
      </button>
      <IconChoiceSheet
        open={open}
        onOpenChange={setOpen}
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
