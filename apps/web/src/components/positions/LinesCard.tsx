import {
  Badge,
  Button,
  Card,
  CardContent,
  cn,
  EmptyState,
  formatSignedPercent,
  Fact,
  FactList,
  IconDisc,
  ItemRow,
  Meter,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { BanknoteIcon, ListPlusIcon, PencilIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { formatPrice, formatQuantity, rowAmount } from '#/components/crypto'
import { SectionTitle } from '#/components/shared'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { positionsQuery } from './queries'
import { lineColor, lineShare, linesStatus, shortName, tickerOf } from './lines'

function tone(cents: number) {
  return cn(
    cents > 0 && 'text-chart-delta-good',
    cents < 0 && 'text-chart-delta-bad',
  )
}

const signed = (cents: number) => `${cents > 0 ? '+' : ''}${formatCents(cents)}`

/** The ticker on a disc of the line's colour; hidden on the narrowest cards. */
function LineBadge({ line, index }: { line: PositionLineDto; index: number }) {
  return (
    <IconDisc
      color={lineColor(index)}
      size="lg"
      className="text-[0.5rem] font-bold tracking-tighter @max-[18rem]:hidden"
    >
      {tickerOf(line)}
    </IconDisc>
  )
}

/** More figures once unfolded (#413, the owner). */
function LineFacts({
  line,
  rate,
  share,
  year,
}: {
  line: PositionLineDto
  rate: number | null
  share: string | null
  year: string
}) {
  const gain = line.gainCents
  const priceNote = line.priceDay
    ? `${formatShortDay(line.priceDay, year)}${line.priceSource === 'manual' ? ' · manuel' : ''}`
    : 'à saisir'
  return (
    // A line each on a phone, three tiles a row from 400px of card (#1101).
    <FactList layout="tiles">
      <Fact label="Investi">
        {line.costCents === null ? '—' : formatCents(line.costCents)}
      </Fact>
      <Fact
        label="Résultat"
        valueClassName={gain === null ? undefined : tone(gain)}
        note={
          rate !== null &&
          gain !== null && (
            <span className={tone(gain)}>{formatSignedPercent(rate)}</span>
          )
        }
      >
        {gain === null ? '—' : signed(gain)}
      </Fact>
      <Fact
        label="Cours"
        // Its day only; « manuel » when typed by hand.
        note={priceNote}
      >
        {line.priceEur ? formatPrice(line.priceEur) : '—'}
      </Fact>
      <Fact label="PRU">
        {line.unitCostEur ? formatPrice(line.unitCostEur) : '—'}
      </Fact>
      <Fact label="Part">{share ?? '—'}</Fact>
      <Fact label="Quantité">{formatQuantity(line.quantity)}</Fact>
    </FactList>
  )
}

/** One ETF; tapping it unfolds its ISIN, cost, result and price (#413, A). */
function PositionLine({
  line,
  index,
  totalCents,
  asOf,
  writable,
  onEdit,
  onPrice,
}: {
  line: PositionLineDto
  index: number
  totalCents: number
  asOf: string
  writable: boolean
  onEdit: () => void
  onPrice: () => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const year = asOf.slice(0, 4)
  const rate =
    line.gainCents !== null && line.costCents
      ? line.gainCents / line.costCents
      : null
  const share =
    line.valueCents !== null ? lineShare(line.valueCents, totalCents) : null
  // From 1 000 € without cents, like the crypto lines: room for the name.
  const value =
    line.valueCents === null ? (
      <Badge variant="warning" outline>
        Sans cours
      </Badge>
    ) : (
      rowAmount(line.valueCents)
    )
  const rateText = rate !== null && line.gainCents !== null && (
    <span className={tone(line.gainCents)}>{formatSignedPercent(rate)}</span>
  )
  const label = [
    line.name,
    line.valueCents === null ? 'sans cours' : formatCents(line.valueCents),
    `${formatQuantity(line.quantity)} parts`,
    rate !== null && `résultat ${formatSignedPercent(rate)}`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li>
      {/* Two lines on every width (#413, the owner): the name and the
          value, then the parts and the result; the rest unfolds. */}
      <ItemRow
        aria-label={label}
        aria-controls={id}
        open={open}
        onClick={() => setOpen(!open)}
        className="gap-2 @min-[400px]:gap-3"
        leading={<LineBadge line={line} index={index} />}
        title={shortName(line.name)}
        // Its share under the name, drawn by its own bar (#1340, the
        // owner's « Une barre par ligne »); the parts unfold.
        subtitle={<span className="tabular-nums">{share ?? 'Sans cours'}</span>}
        amount={value}
        amountNote={rateText}
        meter={
          <ShareBar
            cents={line.valueCents}
            totalCents={totalCents}
            color={lineColor(index)}
          />
        }
      />
      <div
        id={id}
        hidden={!open}
        className="mb-3 space-y-3 px-2 pt-1 text-xs @[18rem]:pl-[52px]"
      >
        <p className="text-muted-foreground">
          ISIN <span className="text-foreground font-mono">{line.isin}</span>
        </p>
        <LineFacts line={line} rate={rate} share={share} year={year} />
        {line.priceOlderThanStatement && (
          <p className="text-muted-foreground">
            Cours plus ancien que le relevé du {formatShortDay(asOf, year)}.
          </p>
        )}
        {writable && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              outline
              variant="secondary"
              iconStart={<PencilIcon />}
              onClick={onEdit}
            >
              Modifier la ligne
            </Button>
            <Button
              size="sm"
              outline
              variant="secondary"
              iconStart={<TagIcon />}
              onClick={onPrice}
            >
              {line.priceEur ? 'Nouveau cours' : 'Saisir le cours'}
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}

/** A row's own bar, as long as its share of the value (#1340). */
function ShareBar({
  cents,
  totalCents,
  color,
}: {
  cents: number | null
  totalCents: number
  color: string
}) {
  if (cents === null || totalCents <= 0) return null
  return (
    <Meter
      value={cents}
      max={totalCents}
      size="sm"
      color={color}
      label="Part de la valeur"
      valueText={lineShare(cents, totalCents)}
    />
  )
}

/**
 * « Lignes » (#413, the owner's « A. Comme le Crypto »): one row per ETF
 * like the Crypto page's « Actifs », each with its own bar as long as its
 * share (#1340, « Une barre par ligne »: no chart and no legend on top),
 * the cash last, the lines' cost. Its statements are in « Plus d’informations » (#447).
 */
export function LinesCard({
  accountId,
  accountType,
  writable,
  onAddLine,
  onEditLine,
  onEditPrice,
  onEditCash,
}: {
  accountId: string
  /** Names the account in the empty state (#414). */
  accountType: 'brokerage' | 'securities'
  writable: boolean
  onAddLine: () => void
  onEditLine: (line: PositionLineDto) => void
  onEditPrice: (line: PositionLineDto) => void
  onEditCash: () => void
}) {
  const positions = useQuery(positionsQuery(accountId))
  const data = positions.data
  if (!data) return null
  const total = data.totals.pricedValueCents
  return (
    <section
      aria-labelledby="account-lines-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle
        id="account-lines-title"
        title="Lignes"
        end={
          <span className="text-muted-foreground text-xs whitespace-nowrap">
            {linesStatus(data)}
          </span>
        }
      />
      <Card className="min-w-0 py-4">
        <CardContent className="@container space-y-4 px-4">
          {data.lines.length === 0 && data.cashCents === 0 ? (
            <EmptyState
              variant="inline"
              icon={<ListPlusIcon />}
              title={
                accountType === 'securities'
                  ? 'Ce que contient votre compte-titres'
                  : 'Ce que contient votre PEA'
              }
              actions={
                writable && (
                  <Button iconStart={<ListPlusIcon />} onClick={onAddLine}>
                    Ajouter une ligne
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ul aria-label="Lignes" className="space-y-0.5">
                {data.lines.map((line, index) => (
                  <PositionLine
                    key={line.isin}
                    line={line}
                    index={index}
                    totalCents={total}
                    asOf={data.asOf ?? ''}
                    writable={writable}
                    onEdit={() => onEditLine(line)}
                    onPrice={() => onEditPrice(line)}
                  />
                ))}
                <li>
                  <ItemRow
                    aria-label={`Liquidités, ${formatCents(data.cashCents)}`}
                    disabled={!writable}
                    onClick={onEditCash}
                    className="gap-2 @min-[400px]:gap-3"
                    leading={
                      <IconDisc
                        color="var(--chart-other)"
                        size="lg"
                        className="@max-[18rem]:hidden"
                      >
                        <BanknoteIcon />
                      </IconDisc>
                    }
                    title="Liquidités"
                    subtitle={
                      total > 0 && (
                        <span className="tabular-nums">
                          {lineShare(data.cashCents, total)}
                        </span>
                      )
                    }
                    amount={rowAmount(data.cashCents)}
                    meter={
                      <ShareBar
                        cents={data.cashCents}
                        totalCents={total}
                        color="var(--chart-other)"
                      />
                    }
                    chevron={writable ? 'right' : 'none'}
                  />
                </li>
              </ul>
              {/* What the lines are worth, what they cost and the difference
                (#413, the owner: « prix de revient » said plainly). */}
              {data.totals.costCents > 0 && (
                <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-0.5 px-2 pt-3 text-sm">
                  <span className="min-w-0 truncate font-medium">Total</span>
                  <span className="text-right font-medium whitespace-nowrap tabular-nums">
                    {formatCents(data.totals.costCents + data.totals.gainCents)}
                  </span>
                  <span className="text-muted-foreground min-w-0 text-xs break-normal tabular-nums">
                    <span className="whitespace-nowrap">
                      acheté {formatWholeEuros(data.totals.costCents)}
                    </span>
                    {data.totals.withoutCostCount > 0 && (
                      <span className="whitespace-nowrap">
                        {' '}
                        · hors {data.totals.withoutCostCount} sans PRU
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      'text-right text-xs whitespace-nowrap tabular-nums',
                      tone(data.totals.gainCents),
                    )}
                  >
                    {data.totals.gainCents > 0 ? '+' : ''}
                    {formatWholeEuros(data.totals.gainCents)}
                  </span>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
