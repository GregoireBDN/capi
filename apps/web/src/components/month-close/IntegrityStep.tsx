import { Button, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type { IntegrityDto, IntegrityFindingDto } from '#/api/types.gen'
import { accountLinkSearch } from '#/components/account-core'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  findingSubject,
  findingText,
  INTEGRITY_WORDS,
  uncheckedText,
} from '@capi/shared/month-review'
import { ROUTES } from '#/lib/routes'

/** The integrity query as the step needs it (#427). */
export interface IntegrityState {
  data: IntegrityDto | undefined
  isPending: boolean
  isError: boolean
  refetch: () => void
}

/**
 * « Cohérence des chiffres » (#427): what the stored data says against
 * itself, each finding with its account and day. Read only: a finding is
 * fixed where it belongs, never here, and it never blocks the close.
 */
export function IntegrityStep({ integrity }: { integrity: IntegrityState }) {
  if (integrity.isPending) {
    return <p className="text-muted-foreground">{INTEGRITY_WORDS.pending}</p>
  }
  if (integrity.isError || !integrity.data) {
    return (
      <>
        <p className="text-muted-foreground">{INTEGRITY_WORDS.failed}</p>
        <Button size="sm" outline onClick={() => integrity.refetch()}>
          Réessayer
        </Button>
      </>
    )
  }
  const { checks, findings } = integrity.data
  const unchecked = uncheckedText(checks)
  return (
    <>
      {findings.length === 0 ? (
        <p className="text-muted-foreground">{INTEGRITY_WORDS.fine}</p>
      ) : (
        <ul className="space-y-1" aria-label="Incohérences">
          {findings.map((finding, index) => (
            <FindingRow key={index} finding={finding} />
          ))}
        </ul>
      )}
      {unchecked && (
        <p className="text-warning-foreground dark:text-warning">{unchecked}</p>
      )}
      {findings.length > 0 && (
        <p className="text-muted-foreground text-xs">
          {INTEGRITY_WORDS.readOnly}
        </p>
      )}
    </>
  )
}

function FindingRow({ finding }: { finding: IntegrityFindingDto }) {
  const amount =
    finding.amountCents === null ? null : formatCents(finding.amountCents)
  return (
    <li
      className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5"
      data-code={finding.code}
    >
      <span className="min-w-[7rem] flex-1">
        {finding.accountId !== null && finding.accountName !== null ? (
          <Link
            to={ROUTES.account}
            params={{ accountId: finding.accountId }}
            search={accountLinkSearch('month-review')}
            className="font-medium break-words hover:underline"
          >
            {finding.accountName}
          </Link>
        ) : (
          <span className="font-medium">{findingSubject(finding)}</span>
        )}
        {finding.date !== null && (
          <>
            {' '}
            <span className="text-muted-foreground whitespace-nowrap">
              · {formatShortDay(finding.date)}
            </span>
          </>
        )}
        <span className="text-muted-foreground block text-xs">
          {findingText(finding)}
        </span>
      </span>
      {amount !== null && (
        <span
          className={cn(
            'ml-auto font-medium whitespace-nowrap tabular-nums',
            finding.check === 'owed' && 'text-chart-delta-bad',
          )}
        >
          {amount}
        </span>
      )}
    </li>
  )
}
