import { cn } from '@capi/ui/lib/utils'
import { numberedScreen, SCREEN_APPS } from '@capi/shared/capture-setup'
import type { SetupScreen } from '@capi/shared/capture-setup'
import { CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/*
 * The iPhone's screen at a step (#1806, the owner's « Écran et pastilles »,
 * 2026-12-30): a drawing in few lines of Raccourcis, of the iPhone's
 * settings or of its share sheet, what to tap ringed in blue and numbered.
 * A drawing, never a copy of iOS: Capi's own type and colours, the words of
 * `@capi/shared/capture-setup`, no card name, no amount. Sizes are in px:
 * the drawing is the same on a phone and on a computer.
 */

/** The number on what to tap, at its corner. */
const Hit = ({ n }: { n: number }) => (
  <span
    aria-hidden
    className="key-primary ring-card absolute -top-[9px] -right-[9px] flex size-[22px] items-center justify-center rounded-full text-[12px] leading-none font-bold ring-2"
  >
    {n}
  </span>
)

const RING = 'ring-primary bg-primary/10 ring-[3px]'

/**
 * Raccourcis's mark, redrawn: two tilted squares over one another on a
 * dark tile. Apple's own picture is not in the repository.
 */
export function ShortcutsMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 34 34"
      aria-hidden
      className={cn('size-[30px] shrink-0', className)}
    >
      <defs>
        <linearGradient id="capi-sc-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5fa2" />
          <stop offset="1" stopColor="#ff9d4d" />
        </linearGradient>
        <linearGradient id="capi-sc-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#31d6f5" />
          <stop offset="1" stopColor="#4b6bff" />
        </linearGradient>
      </defs>
      <rect width="34" height="34" rx="9" fill="#1d1f3a" />
      <rect
        x="10"
        y="6"
        width="14"
        height="14"
        rx="4"
        transform="rotate(45 17 13)"
        fill="url(#capi-sc-a)"
      />
      <rect
        x="10"
        y="14"
        width="14"
        height="14"
        rx="4"
        transform="rotate(45 17 21)"
        fill="url(#capi-sc-b)"
        opacity="0.9"
      />
    </svg>
  )
}

/** The app a step happens in: its mark when Capi draws one, its name. */
export function ScreenApp({ screen }: { screen: SetupScreen }) {
  return (
    <p className="flex items-center justify-center gap-2 text-[16px] leading-none font-semibold">
      {screen.app === 'shortcuts' && <ShortcutsMark />}
      {SCREEN_APPS[screen.app]}
    </p>
  )
}

/** A round key of the screen's top, as iOS draws them. */
const TopKey = ({ children, hit }: { children: ReactNode; hit?: number }) => (
  <span
    className={cn(
      'bg-card relative flex h-[28px] min-w-[28px] items-center justify-center rounded-full px-2 text-[13px] leading-none font-medium',
      hit ? RING : 'shadow-sm',
    )}
  >
    {children}
    {hit ? <Hit n={hit} /> : null}
  </span>
)

export function PhoneScreen({ screen }: { screen: SetupScreen }) {
  const { groups, actionHit, footHit } = numberedScreen(screen)
  return (
    <div
      aria-hidden
      className="bg-background border-foreground flex w-[250px] max-w-full shrink-0 flex-col gap-[9px] rounded-[26px] border-[5px] px-[11px] pt-[11px] pb-[13px] text-left text-[13px] leading-tight"
    >
      <div className="flex items-center justify-between">
        <TopKey>
          {/* iOS's own back mark, drawn here: the panels' ‹ is @capi/ui's. */}
          <svg viewBox="0 0 16 16" className="size-[13px]" fill="none">
            <path
              d="M10 3 5 8l5 5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </TopKey>
        {screen.action && <TopKey hit={actionHit}>{screen.action}</TopKey>}
      </div>
      <p className="px-[4px] text-[19px] leading-none font-bold tracking-tight">
        {screen.title}
      </p>
      {groups.map((group, i) => (
        <div key={i} className="flex flex-col gap-[5px]">
          {group.label && (
            <p className="text-muted-foreground px-[9px] text-[11px] leading-none font-medium">
              {group.label}
            </p>
          )}
          <div className="bg-card flex flex-col rounded-[13px]">
            {group.rows.map((row) => (
              <div
                key={row.text}
                className={cn(
                  'relative flex min-h-[34px] items-center gap-1.5 rounded-[11px] px-[9px]',
                  row.hit > 0 && RING,
                )}
              >
                <span className="min-w-0 flex-1 truncate">{row.text}</span>
                {row.ticked && (
                  <CheckIcon
                    className="text-primary size-[15px] shrink-0"
                    strokeWidth={3}
                  />
                )}
                {row.hit > 0 && <Hit n={row.hit} />}
              </div>
            ))}
          </div>
        </div>
      ))}
      {screen.foot && (
        <span
          className={cn(
            'bg-card relative mt-[26px] flex size-[38px] items-center justify-center self-center rounded-full text-[20px] leading-none font-medium',
            RING,
          )}
        >
          {screen.foot}
          <Hit n={footHit} />
        </span>
      )}
    </div>
  )
}
