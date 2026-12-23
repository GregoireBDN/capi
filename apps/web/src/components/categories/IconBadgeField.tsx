import { cn, IconDisc } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import type { CategoryIcon } from '#/api/types.gen'
import {
  CATEGORY_ICONS,
  categoryIconComponent,
  searchCategoryIcons,
} from './category-icons'
import { IconChoiceSheet } from './IconChoiceSheet'

/**
 * The icon of a category, an envelope or a budget line (#1260): the big badge
 * itself, with a pencil, opens the searchable grid. No « Icône » row beside it
 * (the owner, 2026-12-23).
 */
export function IconBadgeField({
  value,
  onChange,
  color,
  label = 'Icône',
  disabled,
  className,
}: {
  value: CategoryIcon | null
  onChange: (icon: CategoryIcon) => void
  /** Colour of what the icon stands for. */
  color: string
  /** Accessible name, e.g. "Icône de Courses". */
  label?: string
  disabled?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const Current = categoryIconComponent(value)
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
      <button
        type="button"
        aria-label={value ? `${label} : ${CATEGORY_ICONS[value].label}` : label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={cn(
          'relative shrink-0 rounded-full transition-transform active:scale-[0.97]',
          'focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] disabled:opacity-50',
          className,
        )}
      >
        <IconDisc
          color={color}
          size="xl"
          className="size-[80px] [&_svg]:size-[36px]"
        >
          <Current aria-hidden />
        </IconDisc>
        <span
          aria-hidden
          className="card-surface text-primary absolute -right-[4px] -bottom-[2px] grid size-[30px] place-items-center rounded-full"
        >
          <PencilIcon className="size-[15px]" strokeWidth={2.4} />
        </span>
      </button>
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
