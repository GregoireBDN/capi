import { cn, formatSignedPercent, SETTING_GROUP_CLASS } from '@capi/ui'
import { PiggyBankIcon, TrendingUpIcon } from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { takesInvestedBase } from '@capi/shared/invested'
import { FactRow } from './FactRow'
import { InvestedNotes, RealisedLine, ValueHeading } from './InvestmentSummary'
import { formatSignedWholeEuros, tone } from './investment-tiles'

/**
 * The top of a PEA, a compte-titres, a life insurance or an employee
 * savings plan (#1340, the owner's « Lignes comme Réglages »): the value,
 * its result under it, then one card of rows, « Investi » first (it opens
 * its editor where it is typed) and the account's own facts after it. No
 * bar and no tile: one figure per row.
 */
export function InvestmentFacts({
  account,
  performance,
  writable,
  asOf,
  due,
  onEditInvested,
  children,
}: {
  account: Pick<AccountDto, 'type' | 'cryptoSource' | 'archivedAt'>
  performance: AccountPerformanceDto
  writable: boolean
  /** After the label, on its line: « au 31 oct. ». */
  asOf?: string
  /** Under the value: « Prix à mettre à jour ». */
  due?: ReactNode
  onEditInvested: () => void
  /** The account's own rows: a PEA's ceiling, a compte-titres' dividends. */
  children?: ReactNode
}) {
  const id = useId()
  const { contributionsCents, gainCents, sinceOneYear } = performance
  const editable = writable && takesInvestedBase(account)
  const known = contributionsCents !== null && gainCents !== null
  return (
    <section aria-labelledby={id} className="@container min-w-0 space-y-3">
      <ValueHeading
        id={id}
        label="Valeur"
        asOf={asOf}
        valueCents={performance.valueCents}
        performance={performance}
        line={
          known && (
            <Signed cents={gainCents} rate={performance.returnRate}>
              de résultat
            </Signed>
          )
        }
      />
      {due}
      <div className={SETTING_GROUP_CLASS}>
        <FactRow
          icon={PiggyBankIcon}
          color="var(--chart-7)"
          label="Investi"
          name={
            known
              ? 'Modifier le montant investi'
              : 'Renseigner le montant investi'
          }
          onClick={editable ? onEditInvested : undefined}
        >
          {known ? (
            formatWholeEuros(contributionsCents)
          ) : (
            <span className="text-muted-foreground font-normal">
              À renseigner
            </span>
          )}
        </FactRow>
        {sinceOneYear && (
          <FactRow
            icon={TrendingUpIcon}
            color="var(--chart-2)"
            label="Sur 1 an"
          >
            <Signed
              cents={sinceOneYear.changeCents}
              rate={sinceOneYear.changeRate}
            />
          </FactRow>
        )}
        {children}
      </div>
      <div className="space-y-2 px-1 empty:hidden">
        <RealisedLine realised={performance.realised} />
        <InvestedNotes
          account={account}
          performance={performance}
          known={known}
          editable={editable}
        />
      </div>
    </section>
  )
}

/** « +485 € · +3,5 % », green or red, then a few quiet words. */
function Signed({
  cents,
  rate,
  children,
}: {
  cents: number
  rate: number | null
  children?: ReactNode
}) {
  return (
    <span className="whitespace-nowrap tabular-nums">
      <span className={cn('font-semibold', tone(cents))}>
        {formatSignedWholeEuros(cents)}
        {rate !== null && ` · ${formatSignedPercent(rate)}`}
      </span>
      {children && <span className="text-muted-foreground"> {children}</span>}
    </span>
  )
}
