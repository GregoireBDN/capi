import { Button, Card, CardContent } from '@capi/ui'
import { PencilIcon } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { formatCents, formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { AccountLogo } from '#/components/shared'
import { investedSourceText, takesInvestedBase } from './invested'
import { InvestedBar, signedCents, Tile, tone } from './investment-tiles'

/**
 * « en un mois » between two month ends, « depuis hier » the day after,
 * « depuis le 30 sept. » otherwise: as short as it can say it (#413).
 */
export function changePeriodText(
  fromDate: string,
  toDate: string | null,
  year: string,
): string {
  if (toDate) {
    const days = daysBetween(fromDate, toDate)
    if (days === 1) return 'depuis hier'
    if (
      isMonthEnd(fromDate) &&
      isMonthEnd(toDate) &&
      monthsBetween(fromDate, toDate) === 1
    ) {
      return 'en un mois'
    }
  }
  return `depuis le ${formatShortDay(fromDate, year)}`
}

const dayNumber = (date: string) =>
  Date.UTC(
    Number(date.slice(0, 4)),
    Number(date.slice(5, 7)) - 1,
    Number(date.slice(8, 10)),
  ) / 86_400_000

function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from)
}

function isMonthEnd(date: string): boolean {
  return dayNumber(date) + 1 === dayNumber(nextDayMonthStart(date))
}

/** The first day of the month after `date`'s. */
function nextDayMonthStart(date: string): string {
  const year = Number(date.slice(0, 4))
  const month = Number(date.slice(5, 7))
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, '0')}-01`
}

function monthsBetween(from: string, to: string): number {
  return (
    (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(to.slice(5, 7)) -
    Number(from.slice(5, 7))
  )
}

/**
 * The summary of every investment account (#360): the value once, its date
 * and its change since the previous value; then « Investi » and the value
 * split into invested and result, the result and the change over one year
 * as two tiles, and one line saying where the invested amount comes from,
 * with « Modifier » where the owner types it. An unknown invested amount is
 * one line and « Renseigner le montant investi », never a « — ».
 */
export function InvestmentSummary({
  account,
  performance,
  writable,
  valueCents = performance.valueCents,
  label = 'Valeur',
  caption,
  asOf,
  status,
  onEditInvested,
  footer,
}: {
  account: Pick<AccountDto, 'type' | 'cryptoSource' | 'archivedAt'>
  performance: AccountPerformanceDto
  writable: boolean
  /** The value shown (a wallet's live holdings), the latest one by default. */
  valueCents?: number | null
  /** What the value is (« Valeur du wallet »). */
  label?: string
  /** Under the value's label: its date and age. */
  caption?: ReactNode
  /** After the label, on its line: « au 31 oct. » (#413). */
  asOf?: string
  /** Under the change: how fresh the figures are (a wallet's chains). */
  status?: ReactNode
  /** Opens the invested amount's editor (accounts that take one). */
  onEditInvested?: () => void
  /** At the end of the card: a PEA's own facts (#413). */
  footer?: ReactNode
}) {
  const id = useId()
  const { contributionsCents, gainCents } = performance
  const editable =
    writable && takesInvestedBase(account) && onEditInvested !== undefined
  const known = contributionsCents !== null && gainCents !== null

  return (
    // The value on the page, what it is made of in the card under it (E,
    // « Sans cartes en haut », #1093).
    <section aria-labelledby={id} className="@container min-w-0 space-y-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <ValueHeading
            id={id}
            label={label}
            asOf={asOf}
            valueCents={valueCents}
            caption={caption}
            status={status}
            performance={performance}
          />
        </div>
        <AccountLogo type={account.type} />
      </div>
      <Card className="min-w-0 py-4">
        <CardContent className="@container space-y-4 px-4">
          <div className="space-y-2">
            {known ? (
              <InvestedBar
                // Coins of unknown cost are out of the bar and the result (#373).
                valueCents={contributionsCents + gainCents}
                investedCents={contributionsCents}
                // Where it is typed, the pencil sits in the block (#413, the
                // owner: no sentence and button under it).
                onEdit={editable ? onEditInvested : undefined}
              />
            ) : (
              <UnknownInvested
                account={account}
                onEdit={editable ? onEditInvested : undefined}
              />
            )}
            <ResultTiles performance={performance} known={known} />
          </div>

          <RealisedLine realised={performance.realised} />
          <InvestedNotes
            account={account}
            performance={performance}
            known={known}
            editable={editable}
          />
          {footer}
        </CardContent>
      </Card>
    </section>
  )
}

/** The value, its label and date, its change since the previous value. */
function ValueHeading({
  id,
  label,
  asOf,
  valueCents,
  caption,
  status,
  performance,
}: {
  id: string
  label: string
  asOf?: string
  valueCents: number | null
  caption?: ReactNode
  status?: ReactNode
  performance: AccountPerformanceDto
}) {
  const { sincePrevious } = performance
  const year = (performance.valueDate ?? '').slice(0, 4)
  const estimated =
    performance.valueEstimated && valueCents === performance.valueCents
  return (
    <div className="space-y-1 px-1">
      <h2 className="text-muted-foreground text-[0.75rem] leading-snug">
        {/* A month end with no statement (#939): never read as one. */}
        <span id={id}>{estimated ? `${label} estimée` : label}</span>
        {asOf && ` ${asOf}`}
      </h2>
      <p className="font-figure text-[min(56px,18cqi)] whitespace-nowrap">
        {valueCents === null ? (
          '—'
        ) : (
          // The big figure in whole euros (#1162), « ≈ » when estimated.
          <>
            {estimated && <span aria-hidden>≈ </span>}
            {formatWholeEuros(valueCents)}
            {estimated && <span className="sr-only"> (estimée)</span>}
          </>
        )}
      </p>
      {caption && <p className="text-muted-foreground text-sm">{caption}</p>}
      {sincePrevious && (
        <p className="text-sm tabular-nums">
          <span className={tone(sincePrevious.changeCents)}>
            {sincePrevious.changeCents > 0 ? '+' : ''}
            {formatCents(sincePrevious.changeCents)}
          </span>{' '}
          <span className="text-muted-foreground">
            {changePeriodText(
              sincePrevious.fromDate,
              performance.valueDate,
              year,
            )}
          </span>
        </p>
      )}
      {status}
    </div>
  )
}

/** An invested amount not known yet: one line, and its button where typed. */
function UnknownInvested({
  account,
  onEdit,
}: {
  account: Pick<AccountDto, 'type' | 'cryptoSource'>
  onEdit?: () => void
}) {
  const crypto = account.type === 'crypto'
  const exchange = crypto && account.cryptoSource === 'exchange'
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-sm">
        {crypto
          ? exchange
            ? 'Vos exports n’indiquent pas le prix d’achat de vos actifs : précisez d’où viennent vos cryptos pour voir le résultat.'
            : 'Le prix de revient de vos cryptos n’est pas encore connu : précisez d’où elles viennent pour voir le résultat.'
          : 'Montant investi pas encore renseigné : le gain ou la perte s’affichera dès qu’il le sera.'}
      </p>
      {onEdit && (
        <Button
          className="w-full"
          outline
          variant="secondary"
          iconStart={<PencilIcon />}
          onClick={onEdit}
        >
          Renseigner le montant investi
        </Button>
      )}
    </div>
  )
}

/** « Résultat » and « Sur 1 an », side by side when both are known. */
function ResultTiles({
  performance,
  known,
}: {
  performance: AccountPerformanceDto
  known: boolean
}) {
  const { gainCents, returnRate, sinceOneYear } = performance
  if (!known && !sinceOneYear) return null
  return (
    <div className="grid grid-cols-2 gap-2">
      {known && gainCents !== null && (
        <Tile
          label="Résultat"
          cents={gainCents}
          rate={returnRate}
          className={sinceOneYear ? undefined : 'col-span-2'}
        />
      )}
      {sinceOneYear && (
        <Tile
          label="Sur 1 an"
          cents={sinceOneYear.changeCents}
          rate={sinceOneYear.changeRate}
          className={known ? undefined : 'col-span-2'}
        />
      )}
    </div>
  )
}

/** Sales into euros (#373): realised, apart from the result. */
function RealisedLine({
  realised,
}: {
  realised: AccountPerformanceDto['realised']
}) {
  if (!realised || realised.count === 0) return null
  return (
    <div className="flex min-h-11 flex-wrap items-baseline gap-x-3 pt-3 text-sm">
      <span className="text-muted-foreground min-w-[9rem] flex-1">
        Plus-value réalisée
      </span>
      <span className="ml-auto text-right tabular-nums">
        <span className={tone(realised.yearCents)}>
          {signedCents(realised.yearCents)}
        </span>{' '}
        <span className="text-muted-foreground text-xs">
          cette année · {signedCents(realised.totalCents)} en tout
          {realised.unknownCount > 0
            ? ` · ${realised.unknownCount} vente${realised.unknownCount > 1 ? 's' : ''} au coût inconnu`
            : ''}
        </span>
      </span>
    </div>
  )
}

/**
 * Where the invested amount comes from: said in its editor where the owner
 * types it (#413), here otherwise (a crypto account's coins of unknown
 * cost); then what was paid in or out since the last value.
 */
function InvestedNotes({
  account,
  performance,
  known,
  editable,
}: {
  account: Pick<AccountDto, 'type' | 'cryptoSource' | 'archivedAt'>
  performance: AccountPerformanceDto
  known: boolean
  editable: boolean
}) {
  if (!known) return null
  const source = investedSourceText(account, performance)
  const linked = performance.linkedAfterValueCents
  return (
    <>
      {source && !editable && (
        <p className="text-muted-foreground text-xs">{source}</p>
      )}
      {linked !== 0 && (
        <p className="text-muted-foreground -mt-2 text-xs">
          {formatCents(Math.abs(linked))} {linked > 0 ? 'versés' : 'retirés'}{' '}
          depuis la dernière valeur : ils compteront avec la prochaine.
        </p>
      )}
    </>
  )
}
