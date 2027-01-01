import { cn } from '@capi/ui/lib/utils'
import type { FlagIconKey } from '@capi/shared/flags'
import type { CategoryIcon } from '#/api/types.gen'
import { CATEGORY_ICON_KEYS, CATEGORY_ICONS } from './category-icons'

interface IconPickerProps {
  /** A flag, chosen in the other list, leaves every icon unchosen. */
  value: CategoryIcon | FlagIconKey | null
  onChange: (icon: CategoryIcon) => void
  /** Colour of the category, for the chosen icon. */
  color: string
  /** Accessible name of the group, e.g. "Icône de Courses". */
  label: string
  disabled?: boolean
}

/**
 * The whole grid in the page (#266), for « Nouvelle enveloppe » only, whose
 * « Nom » step has the room (the owner likes it so). Every other form takes
 * `IconBadgeField` (#1260).
 */
export function IconPicker({
  value,
  onChange,
  color,
  label,
  disabled,
}: IconPickerProps) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid grid-cols-[repeat(auto-fill,minmax(2rem,1fr))] gap-1"
    >
      {CATEGORY_ICON_KEYS.map((key) => {
        const { icon: Icon, label: name } = CATEGORY_ICONS[key]
        const selected = key === value
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            title={name}
            disabled={disabled}
            onClick={() => onChange(key)}
            className={cn(
              'text-muted-foreground hover:bg-muted focus-visible:ring-ring flex size-8 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50',
              selected && 'ring-foreground ring-2',
            )}
            style={
              selected
                ? {
                    color,
                    backgroundColor: `color-mix(in srgb, ${color} 16%, var(--panel-tile, transparent))`,
                  }
                : undefined
            }
          >
            <Icon className="size-[0.9rem]" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
