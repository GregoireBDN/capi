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
 * the drawing is the same on a phone and on a computer. It is a telephone
 * (his ask, 2026-12-30): rounded at the top with its island, as wide as
 * the card lets it, and cut by the card's foot, never closed at the bottom.
 * A step's sentence
 * is written in the screen's field, its « Copier » on the field's corner
 * (`corner`, the owner's « La phrase dans l'écran », 2026-12-30): the one
 * thing of the drawing that is a real key, so the rest alone is hidden
 * from a screen reader.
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

/** The telephone's lower half, hung from the card's top: the key to tap. */
const PhoneFoot = ({ sign, hit }: { sign: string; hit: number }) => (
  <div
    aria-hidden
    className="bg-background border-foreground flex min-h-[200px] w-full max-w-[310px] flex-1 flex-col items-center justify-end gap-[16px] rounded-b-[40px] border-[6px] border-t-0 pb-[9px]"
  >
    <span
      className={cn(
        'relative flex size-[52px] items-center justify-center rounded-full text-[28px] leading-none',
        RING,
      )}
    >
      {sign}
      <Hit n={hit} />
    </span>
    <span className="bg-foreground h-[4px] w-[104px] rounded-full" />
  </div>
)

export function PhoneScreen({
  screen,
  corner,
}: {
  screen: SetupScreen
  /** The key on the corner of the field the sentence is written in. */
  corner?: ReactNode
}) {
  const { groups, actionHit, footHit } = numberedScreen(screen)
  if (screen.foot) return <PhoneFoot sign={screen.foot} hit={footHit} />
  return (
    <div className="bg-background border-foreground flex min-h-[270px] w-full max-w-[310px] flex-1 flex-col gap-[9px] rounded-t-[40px] border-[6px] border-b-0 px-[14px] pt-[10px] pb-[26px] text-left text-[13px] leading-tight">
      <span
        aria-hidden
        className="bg-foreground mb-[3px] h-[19px] w-[68px] shrink-0 self-center rounded-full"
      />
      <div aria-hidden className="flex items-center justify-between">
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
      <p
        aria-hidden
        className="px-[4px] text-[19px] leading-none font-bold tracking-tight"
      >
        {screen.title}
      </p>
      {groups.map((group, i) => (
        <div key={i} className="flex flex-col gap-[5px]">
          {group.label && (
            <p
              aria-hidden
              className="text-muted-foreground px-[9px] text-[11px] leading-tight font-medium"
            >
              {group.label}
            </p>
          )}
          <div className="bg-card flex flex-col rounded-[13px]">
            {group.rows.map((row) => (
              <div
                key={row.text}
                className={cn(
                  'relative flex min-h-[34px] items-center gap-1.5 rounded-[11px] px-[9px]',
                  (row.hit > 0 || row.typed) && RING,
                  row.typed && 'pt-[9px] pb-[24px]',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'min-w-0 flex-1',
                    row.typed ? 'text-[13.5px] leading-snug' : 'truncate',
                  )}
                >
                  {row.text}
                </span>
                {row.typed && corner ? (
                  <span className="absolute -right-[8px] -bottom-[17px]">
                    {corner}
                  </span>
                ) : null}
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
    </div>
  )
}
