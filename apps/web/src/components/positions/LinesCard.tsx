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
import { formatPrice, formatQuantity } from '#/components/crypto'
import { AddPill, SectionTitle } from '#/components/shared'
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

/**
 * The ticker in the line's colour on its pale disc, as in the app (#1548);
 * only a 320px phone leaves it out, for the name to stay whole.
 */
function LineBadge({ line, index }: { line: PositionLineDto; index: number }) {
  return (
    <IconDisc
      color={lineColor(index)}
      tone="tint"
      size="lg"
      className="text-[0.5rem] font-bold tracking-tighter @max-[14rem]:hidden"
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
  // Whole euros: one figure a row; the cents are in what unfolds.
  const value =
    line.valueCents === null ? (
      <Badge variant="warning" outline>
        Sans cours
      </Badge>
    ) : (
      formatWholeEuros(line.valueCents)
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
        // A name, an amount, its own bar (#1340, the owner's « Nom,
        // montant, barre »): the share, the result and the parts unfold.
        amount={value}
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
        className="mb-3 space-y-3 px-2 pt-1 text-xs @[14rem]:pl-[52px]"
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
 * the cash last. A row is a name, an amount in whole euros and its bar
 * (« Nom, montant, barre »); everything else unfolds. Its statements are in « Plus d’informations » (#447).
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
  const empty = data.lines.length === 0 && data.cashCents === 0
  return (
    <section
      aria-labelledby="account-lines-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle
        id="account-lines-title"
        title="Lignes"
        note={linesStatus(data)}
        end={
          writable &&
          !empty && <AddPill label="Ajouter une ligne" onClick={onAddLine} />
        }
      />
      {/* On a phone the rows reach the card's edges, as in the app (#1548):
          a ticker, a whole name and its amount fit down to 320px. */}
      <Card className="min-w-0 py-1 md:py-4">
        <CardContent className="@container space-y-4 px-1 md:px-4">
          {empty ? (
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
                      <IconDisc size="lg" className="@max-[14rem]:hidden">
                        <BanknoteIcon />
                      </IconDisc>
                    }
                    title="Liquidités"
                    amount={formatWholeEuros(data.cashCents)}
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
            </>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
