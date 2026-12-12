import { maskAmount } from '@capi/ui/lib/discreet'
import { Button, cn, formatSignedPercent, formatWholeEuros } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import { formatCents } from '#/lib/money'

/**
 * The figures of an investment account's summary (#360): « Investi » as a
 * bar, the result and the change over a year as tiles.
 */

const signedWholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
})
const formatSignedWholeEuros = (cents: number) =>
  maskAmount(signedWholeEuros.format(cents / 100))

/** « +2 000,00 € », « −150,00 € ». */
export function signedCents(cents: number): string {
  return maskAmount(`${cents > 0 ? '+' : ''}${formatCents(cents)}`)
}

export function tone(cents: number) {
  return cn(
    cents > 0 && 'text-chart-delta-good',
    cents < 0 && 'text-chart-delta-bad',
  )
}

/** A figure with its rate under it: Résultat, Sur 1 an. */
export function Tile({
  label,
  cents,
  rate,
  note,
  className,
}: {
  label: string
  cents: number
  rate: number | null
  /** Under the figure when there is no rate (« ventes »). */
  note?: string
  className?: string
}) {
  return (
    <div
      className={cn(
        // Narrow padding and a figure sized on the tile: at 320px half the
        // card is narrower than « +1 554 € » at 0.8rem (#684).
        'bg-muted/50 @container min-w-0 rounded-lg px-2 py-2',
        className,
      )}
    >
      <p className="text-muted-foreground truncate text-xs">{label}</p>
      <p
        className={cn(
          'text-[clamp(0.7rem,15cqi,1.15rem)] font-semibold whitespace-nowrap tabular-nums',
          tone(cents),
        )}
      >
        {formatSignedWholeEuros(cents)}
      </p>
      {rate !== null && (
        <p
          className={cn('text-xs whitespace-nowrap tabular-nums', tone(cents))}
        >
          {formatSignedPercent(rate)}
        </p>
      )}
      {rate === null && note && (
        <p className="text-muted-foreground truncate text-xs">{note}</p>
      )}
    </div>
  )
}

/**
 * « Investi 13 800 € », then the value as one bar: what was put in, and the
 * result (green) or what was lost (red) (#360, the owner's « Barre »).
 */
export function InvestedBar({
  valueCents,
  investedCents,
  onEdit,
}: {
  valueCents: number
  investedCents: number
  /** A pencil beside the amount, for the accounts where it is typed. */
  onEdit?: () => void
}) {
  const gain = valueCents - investedCents
  const total = Math.max(valueCents, investedCents)
  const base = Math.min(valueCents, investedCents)
  const share = (cents: number) =>
    total > 0 ? `${(cents / total) * 100}%` : '0%'
  return (
    <div className="bg-muted/50 space-y-2 rounded-lg px-3 py-2.5">
      <div className="flex items-center gap-3">
        <span className="text-muted-foreground shrink-0 text-sm break-normal">
          Investi
        </span>
        <span className="ml-auto text-base font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(investedCents)}
        </span>
        {onEdit && (
          <Button
            size="sm"
            variant="secondary"
            ghost
            iconOnly
            className="-my-1.5 -mr-1.5 shrink-0"
            aria-label="Modifier le montant investi"
            onClick={onEdit}
          >
            <PencilIcon />
          </Button>
        )}
      </div>
      <div
        role="img"
        aria-label={
          gain >= 0
            ? `Valeur : ${formatCents(investedCents)} investis et ${formatCents(gain)} de résultat`
            : `Valeur : ${formatCents(investedCents)} investis, dont ${formatCents(-gain)} perdus`
        }
        className="bg-background flex h-2.5 overflow-hidden rounded-full"
      >
        <span
          className="bg-muted-foreground/40 h-full"
          style={{ width: share(base) }}
        />
        {gain !== 0 && (
          <span
            className={cn(
              'border-background h-full border-l-2',
              gain > 0 ? 'bg-chart-delta-good' : 'bg-chart-delta-bad/60',
            )}
            style={{ width: share(Math.abs(gain)) }}
          />
        )}
      </div>
    </div>
  )
}
