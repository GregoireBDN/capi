import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { ToggleGroup } from 'radix-ui'
import type { ThemeMode } from '#/lib/use-theme'
import { useThemePreference } from '#/lib/use-theme-preference'

const THEMES: readonly { value: ThemeMode; label: string }[] = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
  { value: 'auto', label: 'Système' },
]

/**
 * The two looks a preview draws. An illustration of each theme, so its
 * colours stay the same whatever the current theme.
 */
const LOOKS = {
  light: { page: '#eef1f8', card: '#ffffff', line: '#d5dae6', key: '#2f6fe0' },
  dark: { page: '#141633', card: '#23264a', line: '#41466f', key: '#4cc3e6' },
} as const

/** A tiny phone screen: a title, two cards and a key. */
function Screen({ look }: { look: keyof typeof LOOKS }) {
  const c = LOOKS[look]
  return (
    <>
      <rect width="60" height="80" fill={c.page} />
      <rect x="8" y="9" width="24" height="5" rx="2.5" fill={c.line} />
      <rect x="8" y="20" width="44" height="18" rx="5" fill={c.card} />
      <rect x="13" y="26" width="20" height="3" rx="1.5" fill={c.line} />
      <rect x="13" y="31" width="12" height="3" rx="1.5" fill={c.key} />
      <rect x="8" y="42" width="44" height="18" rx="5" fill={c.card} />
      <rect x="13" y="48" width="26" height="3" rx="1.5" fill={c.line} />
      <rect x="13" y="53" width="16" height="3" rx="1.5" fill={c.line} />
      <circle cx="30" cy="70" r="4.5" fill={c.key} />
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
 * The theme as three pictures (« Apparence », 2026-12-05): a little screen
 * in each look, the system one half and half, its name and a round check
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
            'group/theme flex min-w-0 flex-col items-center gap-2 rounded-2xl px-0 py-1 outline-none',
            'focus-visible:ring-ring/50 focus-visible:ring-[3px]',
          )}
        >
          <span
            className={cn(
              'block w-full max-w-28 overflow-hidden rounded-xl shadow-sm transition-shadow',
              'ring-2 ring-transparent ring-offset-2 ring-offset-transparent',
              'group-data-[state=on]/theme:ring-primary',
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
