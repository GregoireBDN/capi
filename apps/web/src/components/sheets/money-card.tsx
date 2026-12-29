import { Button, FieldError, PANEL_CLOSE, SheetClose } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  ChevronLeftIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  XIcon,
} from 'lucide-react'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { OVERDRAWN } from '@capi/shared/account-values'
import type { PanelFact } from '@capi/shared/panel-facts'
import { CardBadge, WalkBadges } from './money-badge'
import type { MoneyBadge, MoneyWalk } from './money-badge'

/**
 * The panel's own keys, drawn in the card's corners: ‹ back to the page it
 * was opened from, or ✕ on a computer (a phone's panel has its grabber).
 */
export interface CardCorners {
  onBack?: () => void
  closable: boolean
}
export const CardCornersContext = createContext<CardCorners>({
  closable: false,
})

/**
 * The one card of a money panel (#1631, the owner's « La pastille »): what it
 * is about as a big round badge on the card's top edge, its name, the gesture
 * in two or three words when the key does not say it, the amount as the big
 * figure, then what is known, a line each. What can be chosen is never in it:
 * it is under the card, a `ChoiceField` each.
 */
export function MoneyCard({
  badge,
  walk,
  name,
  gesture,
  overdrawn = false,
  facts = [],
  id,
  error,
  rows,
  onPage = false,
  children,
}: {
  badge: MoneyBadge
  /** One amount after the other: every badge, `badge` the current one. */
  walk?: MoneyWalk
  name: string
  gesture?: string
  /** A balance below zero: the card says so in the gesture's place. */
  overdrawn?: boolean
  facts?: readonly PanelFact[]
  /** The amount's own id: the error is read with it. */
  id: string
  /** Takes the last fact's place: the panel keeps its height. */
  error?: string | null
  /** Under the facts: the parts of the amount, each one a tap away. */
  rows?: ReactNode
  /** On the page itself, not in a panel: nothing to take down. */
  onPage?: boolean
  /** The figure (`BigAmountField`), and its key (`WithShortcut`). */
  children: ReactNode
}) {
  const known = facts.filter((fact) => !fact.wrong)
  const limit = error ? undefined : facts.find((fact) => fact.wrong)
  return (
    <div
      className={cn(
        'card-surface rounded-card relative mt-[40px] px-3 pt-[50px] pb-[10px]',
        onPage && '[--badge-ring:var(--background)]',
      )}
    >
      {/* The top of the panel, where a finger takes it down (#1165). */}
      {!onPage && (
        <div
          aria-hidden
          data-slot="sheet-header"
          className="absolute inset-x-0 -top-[70px] h-[140px] touch-none"
        />
      )}
      {walk ? <WalkBadges {...walk} /> : <CardBadge badge={badge} />}
      <Corners />
      <p
        className={cn(
          'relative px-[44px] text-center text-[20px] leading-tight font-semibold break-words',
          // From one to the next, the panel keeps its height.
          walk ? 'line-clamp-1' : 'line-clamp-2',
        )}
      >
        {name}
      </p>
      {gesture && (
        <p
          className={cn(
            'relative px-2 pt-0.5 text-center text-[15px] leading-tight font-medium',
            overdrawn ? 'font-semibold' : 'text-muted-foreground',
          )}
        >
          {overdrawn ? OVERDRAWN : gesture}
        </p>
      )}
      <div className="relative py-2">{children}</div>
      <Facts facts={error ? facts.slice(0, -1) : known} />
      {limit && (
        <p
          id={`${id}-error`}
          role="alert"
          className={cn(FACT_CLASS, 'text-destructive px-1.5 font-semibold')}
        >
          <span className="min-w-0 flex-1">{limit.label}</span>
          <span className="text-[20px] whitespace-nowrap tabular-nums">
            {limit.value}
          </span>
        </p>
      )}
      {error && (
        <div className={cn(FACT_CLASS, 'justify-center')}>
          <FieldError id={`${id}-error`} className="justify-center text-center">
            {error}
          </FieldError>
        </div>
      )}
      {rows}
    </div>
  )
}

/** Every line under the figure: one in another's place moves nothing. */
const FACT_CLASS =
  'flex min-h-[48px] items-center gap-3 text-[17px] leading-tight'

function Facts({ facts }: { facts: readonly PanelFact[] }) {
  if (facts.length === 0) return null
  return (
    <dl className="px-1.5">
      {facts.map(({ label, value, tone, strong }) => (
        <div key={label} className={FACT_CLASS}>
          <dt
            className={cn(
              'min-w-0 flex-1',
              strong ? 'font-semibold' : 'text-muted-foreground',
            )}
          >
            {label}
          </dt>
          <dd
            className={cn(
              'font-semibold whitespace-nowrap tabular-nums',
              strong && 'text-[20px]',
            )}
          >
            {tone ? <TonePill tone={tone}>{value}</TonePill> : value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** « ↗ 750 € »: gained in green, lost in grey, as on the account's page. */
function TonePill({
  tone,
  children,
}: {
  tone: 'good' | 'bad'
  children: ReactNode
}) {
  const Icon = tone === 'good' ? TrendingUpIcon : TrendingDownIcon
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 rounded-full py-[5px] pr-3 pl-2.5',
        tone === 'good'
          ? 'text-chart-delta-good bg-[color-mix(in_srgb,var(--done)_18%,var(--card))]'
          : 'text-chart-delta-bad bg-muted',
      )}
    >
      <Icon aria-hidden className="size-[18px]" />
      {children}
    </span>
  )
}

function Corners() {
  const { onBack, closable } = useContext(CardCornersContext)
  const look = cn(
    PANEL_CLOSE,
    'bg-glass-fill absolute top-[12px] z-10 shadow-none',
  )
  if (onBack)
    return (
      <Button
        type="button"
        variant="secondary"
        iconOnly
        className={cn(look, 'left-[12px]')}
        aria-label="Retour"
        onClick={onBack}
      >
        <ChevronLeftIcon aria-hidden />
      </Button>
    )
  if (!closable) return null
  return (
    <SheetClose asChild>
      <Button
        type="button"
        variant="secondary"
        iconOnly
        className={cn(look, 'right-[12px]')}
        aria-label="Fermer"
      >
        <XIcon aria-hidden />
      </Button>
    </SheetClose>
  )
}
