import {
  Badge,
  Button,
  Card,
  CardContent,
  cn,
  EmptyState,
  formatSignedPercent,
  IconDisc,
  ItemRow,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { BanknoteIcon, ListPlusIcon } from 'lucide-react'
import type { PositionLineDto } from '#/api/types.gen'
import { AddPill, SectionTitle } from '#/components/shared'
import { heldText } from '@capi/shared/holding'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import type { PositionPanel } from './panel'
import { positionsQuery } from './queries'
import { lineRate, linesStatus, shortName } from '@capi/shared/positions'
import { TitleBadge } from './TitleBadge'

function tone(cents: number) {
  return cn(
    cents > 0 && 'text-chart-delta-good',
    cents < 0 && 'text-chart-delta-bad',
  )
}

/** Only a 320px phone leaves it out, for the name to stay whole. */
const NARROW = '@max-[14rem]:hidden'

/** One title, as in a broker's own list (#1955); a tap opens its panel. */
function PositionLine({
  line,
  onOpen,
}: {
  line: PositionLineDto
  onOpen: (panel: PositionPanel) => void
}) {
  const rate = lineRate(line)
  // Whole euros: one figure a row; the cents are in its panel.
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
      <ItemRow
        aria-label={label}
        onClick={() => onOpen({ on: 'title', isin: line.isin })}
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
    </li>
  )
}

/**
 * « Titres » (#413; as a broker's list, #1955): one row per
 * title, largest first, the cash last. A row has its logo, how many at what
 * price, its value in whole euros and what it gained; the rest is in its
 * panel (`TitleSheet`). Its statements are in « Plus d’informations » (#447).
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
  const addLine = () => onOpen({ on: 'add' })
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
                  <PositionLine key={line.isin} line={line} onOpen={onOpen} />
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
