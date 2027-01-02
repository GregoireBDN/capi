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
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  BanknoteIcon,
  ListPlusIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  TagIcon,
} from 'lucide-react'
import { useId, useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { formatPrice, formatQuantity } from '#/components/crypto'
import { AddPill, SectionTitle } from '#/components/shared'
import { heldText } from '@capi/shared/holding'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { TRADE_WORDS } from '@capi/shared/trades'
import type { PositionPanel } from './panel'
import { positionsQuery } from './queries'
import {
  lineRate,
  lineShare,
  linesStatus,
  shortName,
} from '@capi/shared/positions'
import { TitleBadge } from './TitleBadge'

function tone(cents: number) {
  return cn(
    cents > 0 && 'text-chart-delta-good',
    cents < 0 && 'text-chart-delta-bad',
  )
}

/** Only a 320px phone leaves it out, for the name to stay whole. */
const NARROW = '@max-[14rem]:hidden'

const signed = (cents: number) => `${cents > 0 ? '+' : ''}${formatCents(cents)}`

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
        label="Prix d’un titre"
        // Its day only; « manuel » when typed by hand.
        note={priceNote}
      >
        {line.priceEur ? formatPrice(line.priceEur) : '—'}
      </Fact>
      <Fact label="Payé par titre">
        {line.unitCostEur ? formatPrice(line.unitCostEur) : '—'}
      </Fact>
      <Fact label="Part">{share ?? '—'}</Fact>
      <Fact label="Quantité">{formatQuantity(line.quantity)}</Fact>
    </FactList>
  )
}

/** One title; tapping it unfolds its ISIN, cost, result and price (#413, A). */
function PositionLine({
  line,
  totalCents,
  asOf,
  writable,
  onOpen,
}: {
  line: PositionLineDto
  totalCents: number
  asOf: string
  writable: boolean
  onOpen: (panel: PositionPanel) => void
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const year = asOf.slice(0, 4)
  const rate = lineRate(line)
  const share =
    line.valueCents !== null ? lineShare(line.valueCents, totalCents) : null
  // Whole euros: one figure a row; the cents are in what unfolds.
  const value =
    line.valueCents === null ? (
      <Badge variant="warning" outline>
        Sans prix
      </Badge>
    ) : (
      formatWholeEuros(line.valueCents)
    )
  const label = [
    line.name,
    line.valueCents === null ? 'sans prix' : formatCents(line.valueCents),
    heldText(line.quantity, null),
    rate !== null && `résultat ${formatSignedPercent(rate)}`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <li>
      {/* As a broker's own list (#1955, after his « pas très pro »):
          its logo, how many at what price, its value and what it gained;
          the rest unfolds. */}
      <ItemRow
        aria-label={label}
        aria-controls={id}
        open={open}
        onClick={() => setOpen(!open)}
        chevron="none"
        leading={<TitleBadge title={line} className={NARROW} />}
        title={shortName(line.name)}
        subtitle={heldText(line.quantity, line.priceEur)}
        amount={value}
        amountNote={
          rate !== null && (
            <span className={tone(line.gainCents ?? 0)}>
              {formatSignedPercent(rate)}
            </span>
          )
        }
      />
      <div
        id={id}
        hidden={!open}
        className="mb-3 space-y-3 px-2 pt-1 text-xs @[14rem]:pl-[56px]"
      >
        <p className="text-muted-foreground">
          ISIN <span className="text-foreground font-mono">{line.isin}</span>
        </p>
        <LineFacts line={line} rate={rate} share={share} year={year} />
        {line.priceOlderThanStatement && (
          <p className="text-muted-foreground">
            Prix plus ancien que le relevé du {formatShortDay(asOf, year)}
          </p>
        )}
        {writable && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              iconStart={<PlusIcon />}
              onClick={() => onOpen({ on: 'buy', line })}
            >
              {TRADE_WORDS.buy.name}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              iconStart={<MinusIcon />}
              onClick={() => onOpen({ on: 'sell', line })}
            >
              {TRADE_WORDS.sell.name}
            </Button>
            <Button
              size="sm"
              outline
              variant="secondary"
              iconStart={<PencilIcon />}
              onClick={() => onOpen({ on: 'line', line })}
            >
              Modifier
            </Button>
            <Button
              size="sm"
              outline
              variant="secondary"
              iconStart={<TagIcon />}
              onClick={() => onOpen({ on: 'price', line })}
            >
              {line.priceEur ? 'Nouveau prix' : 'Taper son prix'}
            </Button>
          </div>
        )}
      </div>
    </li>
  )
}

/**
 * « Titres » (#413; as a broker's list, #1955): one row per
 * title, largest first, the cash last. A row has its logo, how many at what
 * price, its value in whole euros and what it gained; everything else
 * unfolds. Its statements are in « Plus d’informations » (#447).
 */
export function LinesCard({
  accountId,
  writable,
  onOpen,
}: {
  accountId: string
  writable: boolean
  onOpen: (panel: PositionPanel) => void
}) {
  const positions = useQuery(positionsQuery(accountId))
  const data = positions.data
  if (!data) return null
  const total = data.totals.pricedValueCents
  const addLine = () => onOpen({ on: 'line' })
  const empty = data.lines.length === 0 && data.cashCents === 0
  return (
    <section
      aria-labelledby="account-lines-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle
        id="account-lines-title"
        title="Titres"
        note={linesStatus(data)}
        end={
          writable &&
          !empty && <AddPill label="Ajouter un titre" onClick={addLine} />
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
              title="Pas encore de titre"
              actions={
                writable && (
                  <Button iconStart={<ListPlusIcon />} onClick={addLine}>
                    Ajouter un titre
                  </Button>
                )
              }
            />
          ) : (
            <>
              <ul aria-label="Titres" className="space-y-0.5">
                {data.lines.map((line) => (
                  <PositionLine
                    key={line.isin}
                    line={line}
                    totalCents={total}
                    asOf={data.asOf ?? ''}
                    writable={writable}
                    onOpen={onOpen}
                  />
                ))}
                <li>
                  <ItemRow
                    aria-label={`Liquidités, ${formatCents(data.cashCents)}`}
                    disabled={!writable}
                    onClick={() => onOpen({ on: 'cash' })}
                    leading={
                      <IconDisc
                        shape="tile"
                        className={cn('size-[44px]', NARROW)}
                      >
                        <BanknoteIcon className="size-[20px]" />
                      </IconDisc>
                    }
                    title="Liquidités"
                    subtitle="Pas encore placé"
                    amount={formatWholeEuros(data.cashCents)}
                    chevron="none"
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
