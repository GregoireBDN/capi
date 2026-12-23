import { cn } from '@capi/ui'
import type { ReactNode } from 'react'
import { readAmountInput } from '@capi/shared/amounts'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from './format'
import { HeroCard } from './HeroCard'
import { NAME_MAX } from './new-subscription'
import type { PlanFigures, Rhythm } from './new-subscription'
import { SECTION_COLORS } from './SectionChoice'
import { SubscriptionMark } from './SubscriptionMark'

const COLOR = SECTION_COLORS.subscription
/** A field on the card: a paler patch of its colour. */
const FIELD =
  'rounded-xl bg-white/20 outline-none placeholder:text-white/75 focus-within:ring-[3px] focus-within:ring-white/70 focus-visible:ring-[3px] focus-visible:ring-white/70'

/**
 * The card of a subscription being followed (#1263), the same as its
 * editor's (#1253): its logo, its name, what it costs, its next charge and
 * its yearly cost. The caller gives the name and the figure, typed or not.
 */
export function PlanCard({
  markName,
  name,
  detail,
  figure,
  figures,
  rhythm,
  paid,
  today,
}: {
  /** What the logo is found from. */
  markName: string
  name: ReactNode
  /** Under the name: the account, the old price. */
  detail?: ReactNode
  figure: ReactNode
  /** null while there is no amount yet. */
  figures: PlanFigures | null
  rhythm: Rhythm
  /** « Payé 180,00 € le 12 nov. », a prepaid one's payment. */
  paid?: ReactNode
  today: string
}) {
  return (
    <HeroCard color={COLOR}>
      <div className="flex items-center gap-3">
        <SubscriptionMark name={markName} color={COLOR} onFill />
        <div className="min-w-0 flex-1">
          {name}
          {detail}
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex min-h-[52px] items-center">{figure}</div>
        {paid && <p className="text-[14px]">{paid}</p>}
      </div>
      {figures && (
        <p className="flex flex-wrap justify-between gap-x-3 text-[15px] font-medium tabular-nums">
          <span>
            {rhythm === 'prepaid' ? 'Renouvelé' : 'Prochain'} le{' '}
            {formatDayMonth(figures.nextOn, today)}
          </span>
          <span>{formatCents(figures.yearlyCents)} par an</span>
        </p>
      )}
    </HeroCard>
  )
}

function Unit({ children }: { children: ReactNode }) {
  return (
    <span className="ml-2 text-[17px] font-medium whitespace-nowrap">
      / {children}
    </span>
  )
}

/** The amount, when its payment sets it. */
export function PlanFigure({ figures }: { figures: PlanFigures }) {
  return (
    <p>
      <span className="font-figure text-[38px] leading-none whitespace-nowrap max-[359px]:text-[32px]">
        {formatCents(figures.figureCents)}
      </span>
      <Unit>{figures.unit}</Unit>
    </p>
  )
}

/** The amount typed on the card, as wide as its digits. */
export function PlanAmountInput({
  value,
  onChange,
  unit,
}: {
  value: string
  onChange: (value: string) => void
  unit: PlanFigures['unit']
}) {
  // Digits share one width in this font; a comma takes half of it.
  const shown = value || '0,00'
  const width = shown.length - (/[.,]/.test(shown) ? 0.5 : 0)
  return (
    <>
      <label
        className={cn(
          FIELD,
          'font-figure flex h-[52px] min-w-0 cursor-text items-center gap-1.5 px-3 text-[34px] leading-none max-[359px]:text-[26px]',
        )}
      >
        <input
          aria-label="Prix de chaque prélèvement"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0,00"
          value={value}
          style={{ width: `${width + 0.1}ch` }}
          className="min-w-0 bg-transparent tabular-nums caret-white outline-none placeholder:text-white/75"
          onChange={(event) => {
            const read = readAmountInput(event.target.value)
            if (read !== null && read.sign !== 'out') onChange(read.amount)
          }}
        />
        <span aria-hidden>€</span>
      </label>
      <Unit>{unit}</Unit>
    </>
  )
}

/** The name typed on the card. */
export function PlanNameInput({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <input
      aria-label="Nom"
      placeholder="Nom"
      value={value}
      maxLength={NAME_MAX}
      autoComplete="off"
      enterKeyHint="done"
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        FIELD,
        'h-[44px] w-full min-w-0 px-3 text-[19px] font-semibold caret-white',
      )}
    />
  )
}
