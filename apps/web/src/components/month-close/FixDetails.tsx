import { Button, cn, IconDisc, ItemRow } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  EqualApproximatelyIcon,
  CheckIcon,
  ChevronRightIcon,
  PaperclipIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AcknowledgeableStep, MonthCloseDto } from '#/api/types.gen'
import { isValuedByHand, UpdateValueButton } from '#/components/accounts'
import { accountLinkSearch } from '#/components/account-core'
import { ReceiptViewer } from '#/components/documents'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import { ROUTES } from '#/lib/routes'

/**
 * What a step left to fix shows in its sheet (#541): each line with where
 * it is fixed. Budget and savings are no longer steps to tick: the month's
 * answer shows them.
 */
const plural = (count: number, one: string, many: string) =>
  `${count} ${count > 1 ? many : one}`

export interface FixProps {
  review: MonthCloseDto
  /** Saving a tick is in flight. */
  saving: boolean
  onAcknowledge: (step: AcknowledgeableStep, seen: boolean) => void
}

/** A link to the page where the step is fixed. */
function FixLink({ children, ...link }: { children: ReactNode } & LinkTarget) {
  return (
    <Button asChild outline variant="secondary" size="sm">
      <Link {...link}>
        {children}
        <ChevronRightIcon aria-hidden />
      </Link>
    </Button>
  )
}

type LinkTarget =
  | {
      to: typeof ROUTES.import | typeof ROUTES.subscriptions
    }
  | {
      to: typeof ROUTES.transactions
      search: { review: true; month: string }
    }
  | {
      to: typeof ROUTES.budget | typeof ROUTES.savings
      search: { month: string }
    }

/** « Vu »: the judgement step ticked from its sheet. */
function Acknowledge({
  step,
  review,
  saving,
  onAcknowledge,
}: FixProps & { step: AcknowledgeableStep }) {
  const seen = review.acknowledged.includes(step)
  return (
    <Button
      size="sm"
      variant={seen ? 'secondary' : 'primary'}
      outline={seen}
      iconStart={<CheckIcon />}
      disabled={review.status === 'closed'}
      loading={saving}
      aria-pressed={seen}
      onClick={() => onAcknowledge(step, !seen)}
    >
      Vu
    </Button>
  )
}

export function ImportsStep({ review }: { review: MonthCloseDto }) {
  const { accounts, gaps } = review.imports
  return (
    <>
      {accounts.length === 0 ? (
        <p className="text-muted-foreground">Aucun compte courant ou livret.</p>
      ) : (
        <ul className="space-y-1">
          {accounts.map((account) => (
            <li
              key={account.id}
              className="flex flex-wrap justify-between gap-x-3 py-1.5"
            >
              <span className="min-w-[7rem] flex-1 break-words">
                {account.name}
              </span>
              <span
                className={cn(
                  'ml-auto text-right',
                  account.upToDate
                    ? 'text-muted-foreground'
                    : 'text-chart-delta-bad',
                )}
              >
                {account.upToDate
                  ? account.lastDate === null
                    ? 'à jour'
                    : `à jour au ${formatShortDay(account.lastDate)}`
                  : account.lastDate === null
                    ? 'aucune donnée'
                    : `au ${formatShortDay(account.lastDate)}, ${plural(account.missingDays, 'jour manquant', 'jours manquants')}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      {gaps.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">Soldes qui ne se suivent pas</p>
          <ul className="space-y-1">
            {gaps.map((gap) => (
              <li
                key={`${gap.accountId}-${gap.toDate}`}
                className="flex flex-wrap justify-between gap-x-3"
              >
                <span className="min-w-[7rem] flex-1">
                  {gap.accountName} : entre le {formatShortDay(gap.fromDate)} et
                  le {formatShortDay(gap.toDate)}
                </span>
                <span className="ml-auto font-medium whitespace-nowrap tabular-nums">
                  {formatCents(gap.differenceCents)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FixLink to={ROUTES.import}>Importer un relevé</FixLink>
    </>
  )
}

export function ReviewQueueStep({ review }: { review: MonthCloseDto }) {
  const { count } = review.reviewQueue
  return (
    <>
      <p className={cn(count === 0 && 'text-muted-foreground')}>
        {count === 0
          ? 'Toutes les opérations du mois sont rangées.'
          : `${plural(count, 'opération', 'opérations')} du mois à revoir.`}
      </p>
      {count > 0 && (
        <FixLink
          to={ROUTES.transactions}
          search={{ review: true, month: review.month }}
        >
          Revoir
        </FixLink>
      )}
    </>
  )
}

export function RecurringStep(props: FixProps) {
  const { suggestedCount, priceChanges, chargedAfterEnd } =
    props.review.recurring
  // #948: the provider's letter, opened from the warning.
  const [proof, setProof] = useState<string | null>(null)
  return (
    <>
      <p className={cn(suggestedCount === 0 && 'text-muted-foreground')}>
        {suggestedCount === 0
          ? 'Tous les prélèvements détectés sont confirmés ou écartés.'
          : `${plural(suggestedCount, 'prélèvement détecté', 'prélèvements détectés')} à confirmer.`}
      </p>
      {chargedAfterEnd.length > 0 && (
        <div className="space-y-1">
          <p className="text-warning-foreground dark:text-warning font-medium">
            Prélevés après la résiliation
          </p>
          <ul className="space-y-1">
            {chargedAfterEnd.map((charge) => (
              <li
                key={charge.id}
                className="flex flex-wrap justify-between gap-x-3"
              >
                <span className="min-w-[7rem] flex-1 break-words">
                  {charge.name}{' '}
                  <span className="text-muted-foreground">
                    le {formatShortDay(charge.chargedOn)}, résilié au{' '}
                    {formatShortDay(charge.endedOn)}
                  </span>
                </span>
                <span className="ml-auto flex items-center gap-2 whitespace-nowrap tabular-nums">
                  {charge.cancellationProofId && (
                    <Button
                      type="button"
                      size="xs"
                      ghost
                      variant="secondary"
                      iconStart={<PaperclipIcon />}
                      onClick={() => setProof(charge.cancellationProofId)}
                    >
                      Preuve
                    </Button>
                  )}
                  {formatCents(charge.amountCents)}
                </span>
              </li>
            ))}
          </ul>
          <ReceiptViewer
            id={proof}
            title="Preuve de résiliation"
            onOpenChange={(open) => !open && setProof(null)}
          />
          <p className="text-muted-foreground">
            Vérifiez la résiliation auprès du fournisseur, ou réactivez
            l’abonnement s’il continue.
          </p>
          {suggestedCount === 0 && (
            <FixLink to={ROUTES.subscriptions}>Voir les abonnements</FixLink>
          )}
        </div>
      )}
      {priceChanges.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">Changements de prix</p>
          <ul className="space-y-1">
            {priceChanges.map((change) => (
              <li
                key={change.id}
                className="flex flex-wrap justify-between gap-x-3"
              >
                <span className="min-w-[7rem] flex-1 break-words">
                  {change.name}{' '}
                  <span className="text-muted-foreground">
                    le {formatShortDay(change.priceChangedOn)}
                  </span>
                </span>
                <span className="ml-auto whitespace-nowrap tabular-nums">
                  {change.previousAmountCents !== null &&
                    `${formatCents(change.previousAmountCents)} → `}
                  {formatCents(change.latestAmountCents)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(priceChanges.length > 0 || chargedAfterEnd.length > 0) && (
        <Acknowledge {...props} step="recurring" />
      )}
      {suggestedCount > 0 && (
        <FixLink to={ROUTES.subscriptions}>Confirmer</FixLink>
      )}
    </>
  )
}

/**
 * The placements whose month end is estimated (#939): no statement came,
 * so the step does not wait for one; named once, never as a statement.
 */
/**
 * Investment values estimated at the month's end (#939): a card of its own
 * under the steps (owner, 2026-12-18: not a line in a card), opening the
 * account when there is one.
 */
export function EstimatedValues({ review }: { review: MonthCloseDto }) {
  const { estimated } = review.investments
  if (estimated.length === 0) return null
  const row = {
    variant: 'card' as const,
    leading: (
      <IconDisc size="lg">
        <EqualApproximatelyIcon />
      </IconDisc>
    ),
    title: estimated.length === 1 ? 'Valeur estimée' : 'Valeurs estimées',
    subtitle: estimated.map((account) => account.name).join(', '),
  }
  if (estimated.length > 1) return <ItemRow {...row} />
  return (
    <ItemRow asChild {...row}>
      <Link
        to={ROUTES.account}
        params={{ accountId: estimated[0].id }}
        search={accountLinkSearch('month-review')}
      />
    </ItemRow>
  )
}

export function InvestmentsStep({ review }: { review: MonthCloseDto }) {
  const { accounts } = review.investments
  if (accounts.length === 0) {
    return (
      <p className="text-muted-foreground">
        Chaque placement a une valeur à la fin du mois.
      </p>
    )
  }
  return (
    <ul className="space-y-1">
      {accounts.map((account) => (
        <li
          key={account.id}
          className="flex min-h-11 flex-wrap items-center gap-x-3 py-1"
        >
          <span className="min-w-[7rem] flex-1">
            <Link
              to={ROUTES.account}
              params={{ accountId: account.id }}
              search={accountLinkSearch('month-review')}
              className="break-words hover:underline"
            >
              {account.name}
            </Link>
            <span className="text-muted-foreground block text-xs">
              {account.lastDate === null
                ? account.balanceOnly
                  ? 'Aucun solde'
                  : 'Aucune valeur'
                : `${account.balanceOnly ? 'Solde' : 'Valeur'} au ${formatShortDay(account.lastDate)}`}
            </span>
          </span>
          {(isValuedByHand(account.type) || account.balanceOnly) && (
            <span className="ml-auto">
              <UpdateValueButton account={account} display="label" />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
