import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { SHORTCUT_SIZE, shortcutWidth } from '@capi/shared/amount-shortcut'
import type { AmountShortcut } from '@capi/shared/amount-shortcut'
import { useRef } from 'react'
import type { ReactNode } from 'react'

/** The figure swells and settles as the key changes it. */
const POP: Keyframe[] = [
  { transform: 'scale(1)' },
  { transform: 'scale(1.08)', offset: 0.4 },
  { transform: 'scale(1)' },
]

/**
 * The big figure (`children`) and, right under it, the one key that fills it
 * (#1632, the owner's « pastille »): « Prendre le maximum : 900 € ». Filled
 * once the figure is the one it put.
 */
export function WithShortcut({
  shortcut,
  onPress,
  bar,
  children,
}: {
  /** null, the figure alone. */
  shortcut: AmountShortcut | null
  onPress: (cents: number) => void
  /** Under the two: what the figure means (`FigureBar`). */
  bar?: ReactNode
  children: ReactNode
}) {
  const figure = useRef<HTMLDivElement>(null)
  function press(cents: number) {
    onPress(cents)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    figure.current?.animate(POP, {
      duration: 320,
      easing: 'cubic-bezier(.2, 1.6, .4, 1)',
    })
  }
  return (
    <>
      <div ref={figure}>{children}</div>
      {shortcut && (
        <div className="@container flex justify-center pt-1.5">
          <Button
            type="button"
            pill
            variant={shortcut.on ? 'primary' : 'secondary'}
            aria-pressed={shortcut.on}
            disabled={shortcut.disabled}
            onClick={() => press(shortcut.cents)}
            // Always one line: smaller on a narrow phone, never on two.
            style={{
              fontSize: `min(${SHORTCUT_SIZE}px, calc((100cqi - 28px) / ${shortcutWidth(shortcut.label)}))`,
            }}
            className={cn(
              'min-h-[46px] px-[clamp(12px,5cqi,18px)] leading-tight font-semibold whitespace-nowrap tabular-nums active:scale-95',
              !shortcut.on &&
                'text-primary hover:bg-[color-mix(in_srgb,var(--primary)_20%,var(--card))] active:bg-[color-mix(in_srgb,var(--primary)_26%,var(--card))] [--control-fill:color-mix(in_srgb,var(--primary)_14%,var(--card))] [--control-shadow:var(--glass-shadow-md)]',
            )}
          >
            {shortcut.label}
          </Button>
        </div>
      )}
      {bar && (
        <div className={cn('pb-1', shortcut ? 'pt-[14px]' : 'pt-1')}>{bar}</div>
      )}
    </>
  )
}
