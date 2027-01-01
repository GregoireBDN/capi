import { cn, IconDisc } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import { useState } from 'react'
import {
  FLAG_NAMES,
  FLAG_SEARCH,
  flagIcon,
  flagOf,
  flagSections,
} from '@capi/shared/flags'
import type { FlagIconKey, IconTab } from '@capi/shared/flags'
import type { CategoryIcon } from '#/api/types.gen'
import { EDGE_BADGE } from '#/components/sheets'
import {
  CATEGORY_ICONS,
  categoryIconComponent,
  searchCategoryIcons,
} from './category-icons'
import { Flag } from './flag-icon'
import { IconChoiceSheet } from './IconChoiceSheet'
import type { IconChoiceSection } from './IconChoiceSheet'
import { IconTabs } from './IconTabs'

/**
 * The icon of a category, an envelope or a budget line (#1260): the badge of
 * its `MoneyCard` itself (`iconField`), with a pencil, opens the searchable
 * grid. No « Icône » row beside it (the owner, 2026-12-23). With `onFlag` (an
 * envelope's), a second list has every country's flag.
 */
export function IconBadgeField({
  value,
  onChange,
  onFlag,
  color,
  label = 'Icône',
  disabled,
}: {
  value: CategoryIcon | FlagIconKey | null
  onChange: (icon: CategoryIcon) => void
  onFlag?: (icon: FlagIconKey) => void
  /** Colour of what the icon stands for. */
  color: string
  /** Accessible name, e.g. "Icône de Courses". */
  label?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const flag = flagOf(value)
  const [tab, setTab] = useState<IconTab>(flag ? 'flags' : 'icons')
  const Current = categoryIconComponent(value)
  const name = flag
    ? FLAG_NAMES[flag]
    : value && CATEGORY_ICONS[value as CategoryIcon].label
  const mark = (icon: CategoryIcon) => {
    const Glyph = categoryIconComponent(icon)
    return (
      <IconDisc color={color} size="lg">
        <Glyph aria-hidden />
      </IconDisc>
    )
  }
  const icons = (query: string): IconChoiceSection[] => [
    {
      choices: searchCategoryIcons(query).map((icon) => ({
        key: icon,
        label: CATEGORY_ICONS[icon].label,
        mark: mark(icon),
        selected: icon === value,
        onPick: () => onChange(icon),
      })),
    },
  ]
  const flags = (query: string): IconChoiceSection[] =>
    flagSections(query).map(({ title, codes }) => ({
      title,
      choices: codes.map((code) => ({
        key: code,
        label: FLAG_NAMES[code],
        mark: (
          <IconDisc size="lg">
            <Flag code={code} />
          </IconDisc>
        ),
        selected: code === flag,
        onPick: () => onFlag?.(flagIcon(code)),
      })),
    }))
  const onFlags = onFlag !== undefined && tab === 'flags'
  return (
    <>
      <button
        type="button"
        aria-label={name ? `${label} : ${name}` : label}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => {
          setTab(flag ? 'flags' : 'icons')
          setOpen(true)
        }}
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
        tabs={onFlag && <IconTabs value={tab} onChange={setTab} />}
        search={
          onFlags
            ? { ...FLAG_SEARCH, placeholder: FLAG_SEARCH.label }
            : {
                label: 'Chercher une icône',
                placeholder: 'Chercher',
                empty: 'Aucune icône',
              }
        }
        sections={onFlags ? flags : icons}
      />
    </>
  )
}
