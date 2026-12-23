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
  Legend,
  SplitBar,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { BanknoteIcon, ListPlusIcon, PencilIcon, TagIcon } from 'lucide-react'
import { useId, useState } from 'react'
import type { PositionLineDto, PositionsDto } from '#/api/types.gen'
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
        subtitle={
          <span className="tabular-nums">
            {formatQuantity(line.quantity)} parts
          </span>
        }
        amount={value}
        amountNote={rateText}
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

/** The value as one bar of its lines and its cash, with a legend. */
function LinesSplit({ data }: { data: PositionsDto }) {
  const priced = data.lines.filter((line) => line.valueCents !== null)
  const total = data.totals.pricedValueCents
  if (total <= 0) return null
  const parts = [
    ...priced.map((line) => ({
      key: line.isin,
      label: shortName(line.name),
      cents: line.valueCents!,
      color: lineColor(data.lines.indexOf(line)),
    })),
    ...(data.cashCents > 0
      ? [
          {
            key: 'cash',
            label: 'Liquidités',
            cents: data.cashCents,
            color: 'var(--chart-other)',
          },
        ]
      : []),
  ]
  return (
    <div className="space-y-2">
      <SplitBar
        label={`Répartition : ${parts
          .map((part) => `${part.label} ${lineShare(part.cents, total)}`)
          .join(', ')}`}
        className="h-2.5"
        track="none"
        parts={parts.map((part) => ({
          key: part.key,
          value: part.cents,
          color: part.color,
        }))}
      />
      <Legend
        aria-hidden
        items={parts.map((part) => ({
          key: part.key,
          label: part.label,
          color: part.color,
          amount: lineShare(part.cents, total),
        }))}
      />
    </div>
  )
}

/**
 * « Lignes » (#413, the owner's « A. Comme le Crypto »): the split of the
 * value, one row per ETF like the Crypto page's « Actifs », the cash last,
 * the lines' cost. Its statements are in « Plus d’informations » (#447).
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
              <LinesSplit data={data} />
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
                  <button
                    type="button"
                    disabled={!writable}
                    onClick={onEditCash}
                    aria-label={`Liquidités, ${formatCents(data.cashCents)}`}
                    className="hover:bg-muted/60 focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm outline-none focus-visible:ring-2 disabled:hover:bg-transparent @min-[400px]:gap-3"
                  >
                    <span
                      aria-hidden
                      className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full @max-[18rem]:hidden"
                    >
                      <BanknoteIcon className="size-4" />
                    </span>
                    {/* Two lines like an ETF: the word and the amount, then
                      its share. */}
                    {/* The amount goes under the word when both don't fit
                      (320px, #684). */}
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
                      <span className="font-medium break-normal">
                        Liquidités
                      </span>
                      <span className="ml-auto text-right font-medium whitespace-nowrap tabular-nums">
                        {rowAmount(data.cashCents)}
                      </span>
                      {total > 0 && (
                        <span className="text-muted-foreground basis-full text-xs tabular-nums">
                          {lineShare(data.cashCents, total)}
                        </span>
                      )}
                    </span>
                    {writable ? (
                      <PencilIcon
                        aria-hidden
                        className="text-muted-foreground size-4 shrink-0"
                      />
                    ) : (
                      <span aria-hidden className="size-4 shrink-0" />
                    )}
                  </button>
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
