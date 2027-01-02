import type { AccountDto, AccountPerformanceDto } from '#/api/types.gen'
import { InvestmentFacts, InvestmentSummary } from '#/components/account-core'
import { PeaFacts, DividendsFact } from '#/components/positions'
import { DueNote } from './DueNote'
import { holdsTitles } from '@capi/shared/accounts'
import { formatShortDay } from '@capi/shared/period'

/**
 * The top of an investment account's page: the value and its facts as rows
 * (#1340), with a PEA's or a compte-titres' own rows; a crypto account keeps
 * the bar and the tiles of its coins (#373).
 */
export function InvestmentTop({
  account,
  performance,
  writable,
  today,
  onUpdate,
  onEditInvested,
}: {
  account: AccountDto
  performance: AccountPerformanceDto
  writable: boolean
  today: string
  /** What the page's round key does: an old value opens it too. */
  onUpdate?: () => void
  onEditInvested: () => void
}) {
  const due = performance.stale && (
    <DueNote type={account.type} onUpdate={onUpdate} />
  )
  if (account.type === 'crypto') {
    return (
      <>
        {due}
        <InvestmentSummary
          account={account}
          performance={performance}
          writable={writable}
        />
      </>
    )
  }
  return (
    <InvestmentFacts
      account={account}
      performance={performance}
      writable={writable}
      // The day in the title, nothing under it (#413, the owner: less
      // text); an old value has its own bubble.
      asOf={
        performance.valueDate
          ? `au ${formatShortDay(performance.valueDate, today.slice(0, 4))}`
          : undefined
      }
      due={due}
      onEditInvested={onEditInvested}
    >
      {account.type === 'brokerage' && (
        <PeaFacts
          account={account}
          investedCents={performance.contributionsCents}
          today={today}
          writable={writable}
        />
      )}
      {holdsTitles(account.type) && (
        <DividendsFact
          accountId={account.id}
          quiet={account.type === 'brokerage'}
        />
      )}
    </InvestmentFacts>
  )
}
