import { cn } from '@capi/ui'
import type { CategoryIcon } from '#/api/types.gen'
import { ColorPalette } from './ColorPalette'
import { IconBadgeField } from './IconBadgeField'

/**
 * The name as big as fits beside the badge: the card's width less the badge
 * and the gaps, over its letters (about 0.56em each). Never under 16px, where
 * an iPhone zooms on the field.
 */
const nameSize = (name: string) =>
  `clamp(16px, calc((100cqi - 148px) / ${Math.max(name.length, 1) * 0.56}), 27px)`

/** What the card sets: a category's or an envelope's look. */
export interface Identity {
  name: string
  icon: CategoryIcon | null
  /** Lowercase `#rrggbb`, or a colour of the theme (`var(--chart-1)`). */
  color: string
}

/** What a tap or a key changed: one of the three. */
export interface IdentityChange {
  name?: string
  icon?: CategoryIcon
  color?: string
}

/**
 * A category or an envelope as it will look (#1286, #1271): its badge (a tap
 * changes the icon) and its name on its colour, then the colours. An
 * estimate line (#1273) has the same card without the colours.
 */
export function IdentityCard({
  value,
  maxLength,
  invalid = false,
  palette = true,
  placeholder = 'Nom',
  onChange,
}: {
  value: Identity
  maxLength: number
  /** The name is missing. */
  invalid?: boolean
  /** Without the colours: what it names takes its colour from elsewhere. */
  palette?: boolean
  placeholder?: string
  onChange: (part: IdentityChange) => void
}) {
  return (
    <div className="card-surface rounded-card @container overflow-hidden">
      <div
        className="flex items-center gap-4 p-4 transition-colors max-[359px]:gap-3 max-[359px]:p-3"
        style={{
          backgroundColor: `color-mix(in srgb, ${value.color} 18%, var(--card))`,
        }}
      >
        <IconBadgeField
          value={value.icon}
          color={value.color}
          onChange={(icon) => onChange({ icon })}
        />
        <input
          aria-label="Nom"
          aria-invalid={invalid}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="done"
          maxLength={maxLength}
          value={value.name}
          onChange={(event) => onChange({ name: event.target.value })}
          style={{ fontSize: nameSize(value.name) }}
          className={cn(
            'placeholder:text-muted-foreground h-[56px] w-full min-w-0 bg-transparent font-bold tracking-tight outline-none',
            'focus-visible:ring-ring/50 -mx-2 rounded-xl px-2 focus-visible:ring-[3px]',
            'aria-invalid:placeholder:text-destructive',
          )}
        />
      </div>
      {palette && (
        <div className="px-2 py-5">
          <ColorPalette
            grid
            label="Couleur"
            value={value.color}
            onChange={(color) => onChange({ color })}
          />
        </div>
      )}
    </div>
  )
}
