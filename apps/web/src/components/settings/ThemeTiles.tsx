import { THEME_WORDS } from '@capi/shared/settings-list'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { ToggleGroup } from 'radix-ui'
import type { ThemeMode } from '#/lib/use-theme'
import { useThemePreference } from '#/lib/use-theme-preference'

const THEMES: readonly { value: ThemeMode; label: string }[] = [
  { value: 'light', label: THEME_WORDS.light },
  { value: 'dark', label: THEME_WORDS.dark },
  { value: 'auto', label: THEME_WORDS.auto },
]

/**
 * The two looks a preview draws, in direction E (#1097): a grey-blue page
 * under white cards (light), graphite under a lighter graphite (dark), the
 * same royal blue. An illustration of each theme, so its colours stay the
 * same whatever the current theme.
 */
const LOOKS = {
  light: {
    page: '#eef1f6',
    card: '#ffffff',
    shadow: '#0f172a14',
    ink: '#14161c',
    line: '#d6dbe6',
    key: '#2f63e1',
    track: '#14161c14',
  },
  dark: {
    page: '#0b0d14',
    card: '#171a26',
    shadow: '#00000099',
    ink: '#eef0f5',
    line: '#343a4f',
    key: '#5b8cff',
    track: '#eef0f51f',
  },
} as const

/**
 * A tiny phone screen in E: the big figure and its bar flat on the page,
 * two white cards with their soft shadow, the tab bar floating at the
 * bottom with the blue +.
 */
function Screen({ look }: { look: keyof typeof LOOKS }) {
  const c = LOOKS[look]
  return (
    <>
      <rect width="60" height="80" fill={c.page} />
      <rect x="8" y="8" width="26" height="7" rx="2" fill={c.ink} />
      <rect x="8" y="19" width="44" height="3" rx="1.5" fill={c.track} />
      <rect x="8" y="19" width="28" height="3" rx="1.5" fill={c.key} />
      <rect x="8" y="28.8" width="44" height="13" rx="4" fill={c.shadow} />
      <rect x="8" y="28" width="44" height="13" rx="4" fill={c.card} />
      <rect x="13" y="33" width="18" height="3" rx="1.5" fill={c.line} />
      <rect x="40" y="33" width="8" height="3" rx="1.5" fill={c.ink} />
      <rect x="8" y="45.8" width="44" height="13" rx="4" fill={c.shadow} />
      <rect x="8" y="45" width="44" height="13" rx="4" fill={c.card} />
      <rect x="13" y="50" width="22" height="3" rx="1.5" fill={c.line} />
      <rect x="40" y="50" width="8" height="3" rx="1.5" fill={c.ink} />
      <rect x="12" y="66.8" width="36" height="9" rx="4.5" fill={c.shadow} />
      <rect x="12" y="66" width="36" height="9" rx="4.5" fill={c.card} />
      <circle cx="30" cy="70.5" r="3.2" fill={c.key} />
    </>
  )
}

function Preview({ mode }: { mode: ThemeMode }) {
  return (
    <svg
      viewBox="0 0 60 80"
      aria-hidden
      className="block h-auto w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      {mode === 'auto' ? (
        <>
          <defs>
            <clipPath id="theme-tile-half">
              <polygon points="60,0 60,80 0,80" />
            </clipPath>
          </defs>
          <Screen look="light" />
          <g clipPath="url(#theme-tile-half)">
            <Screen look="dark" />
          </g>
        </>
      ) : (
        <Screen look={mode} />
      )}
    </svg>
  )
}

/**
 * The theme as three pictures (Compte › Apparence, #1858): a little screen
 * in each look on a white card (#1097), the system one half and half, its name and a round check
 * under it. Applied at once and saved on the account. Radio semantics: an
 * arrow key moves to the next one and chooses it.
 */
export function ThemeTiles({ labelledBy }: { labelledBy: string }) {
  const { mode, setPreference } = useThemePreference()

  return (
    <ToggleGroup.Root
      type="single"
      role="radiogroup"
      aria-labelledby={labelledBy}
      value={mode}
      onValueChange={(value) => {
        if (value && value !== mode) void setPreference(value as ThemeMode)
      }}
      className="@container grid grid-cols-3 gap-2"
    >
      {THEMES.map(({ value, label }) => (
        <ToggleGroup.Item
          key={value}
          value={value}
          role="radio"
          aria-checked={mode === value}
          aria-label={label}
          className={cn(
            // Each choice a white card (direction E: what is tapped is a
            // card), so the light picture never melts into the page.
            'group/theme card-surface rounded-card flex min-w-0 flex-col items-center gap-2 p-2 pb-3 outline-none',
            'ring-2 ring-transparent transition-shadow data-[state=on]:ring-primary',
            'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          )}
        >
          <span
            className={cn(
              'shadow-glass-sm block w-full max-w-28 overflow-hidden rounded-[10px]',
            )}
          >
            <Preview mode={value} />
          </span>
          <span className="max-w-full text-[min(15px,5.4cqi)] leading-tight font-medium whitespace-nowrap">
            {label}
          </span>
          <span
            aria-hidden
            className={cn(
              'flex size-[22px] items-center justify-center rounded-full transition-colors',
              'border-muted-foreground/40 border-[1.5px]',
              'group-data-[state=on]/theme:bg-primary group-data-[state=on]/theme:text-primary-foreground group-data-[state=on]/theme:border-primary',
            )}
          >
            <CheckIcon
              strokeWidth={3}
              className="size-[13px] opacity-0 group-data-[state=on]/theme:opacity-100"
            />
          </span>
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
