import { cn } from '@capi/ui'
import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import { gainTone } from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { ARCH_PALE_SHADE, archShade } from '@capi/shared/arch-gauge'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { AskButton } from '#/components/access'
import { ACCOUNT_TYPE_ICONS, ArchFigure } from '#/components/shared'
import type { ArchPart } from '#/components/shared'

/**
 * One arc per account, the heaviest first, in shades of the section's
 * colour: one hue, so the page stays calm (the owner, 2026-12-26).
 */
function accountParts(accounts: AccountListItem[], color: string): ArchPart[] {
  const weighing = accounts
    .filter((account) => (account.valueCents ?? 0) > 0)
    .sort((a, b) => (b.valueCents ?? 0) - (a.valueCents ?? 0))
  return weighing.map((account, position) => {
    const shade = archShade(position, weighing.length)
    const Icon = ACCOUNT_TYPE_ICONS[account.type].icon
    return {
      key: account.id,
      value: account.valueCents ?? 0,
      color: `color-mix(in oklab, ${color} ${Math.round(shade * 100)}%, var(--background))`,
      icon: <Icon strokeWidth={2.25} />,
      pale: shade < ARCH_PALE_SHADE,
      flat: true,
    }
  })
}

/**
 * The top of a section of Patrimoine (« Liquidités », « Investissements »;
 * the owner's « A · Jauge », 2026-12-27): its total in big under the arch
 * of a gauge, an arc per account. The investments' latent gain is the one
 * line under the figure, in euros; no rate, no ring (undoing #944 here).
 */
export function SectionFigure({
  label,
  totalCents,
  accounts,
  color,
  gainCents = null,
}: {
  /** The section's name, for screen readers. */
  label: string
  totalCents: number
  /** The section's rows, as listed under it. */
  accounts: AccountListItem[]
  /** The section's colour, a CSS value. */
  color: string
  /** The investments' result, when it is known. */
  gainCents?: number | null
}) {
  const tone = gainTone(gainCents)
  const Trend =
    gainCents !== null && gainCents < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <div data-slot="answer-figure" className="px-1 pt-1 pb-3">
      <ArchFigure
        label={`${label} : ${formatWholeEuros(totalCents)}`}
        headName={label}
        value={formatWholeEuros(totalCents)}
        parts={accountParts(accounts, color)}
        above={
          gainCents !== null && (
            <span
              data-slot="section-gain"
              className={cn(
                'inline-flex items-center justify-center gap-1 text-xs font-semibold whitespace-nowrap tabular-nums',
                tone === 'good' && 'text-chart-delta-good',
                tone === 'bad' && 'text-chart-delta-bad',
                tone === 'neutral' && 'text-muted-foreground',
              )}
            >
              <Trend aria-hidden className="size-[1.1em]" />
              <span className="sr-only">Résultat </span>
              {formatSignedWholeEuros(gainCents)}
            </span>
          )
        }
      />
    </div>
  )
}

/**
 * At the end of the Investissements title (E, #1093): « ✳ Demander » to
 * update the investments (#1059).
 */
export function InvestmentsTools() {
  return <AskButton phrase="investments" compact />
}
