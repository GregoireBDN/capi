import { useMutation, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check, ChevronRight, RotateCw } from 'lucide-react-native'
import { formatCents } from '@capi/shared/money'
import {
  chargedAfterEndText,
  findingSubject,
  findingText,
  gapText,
  importStatus,
  INTEGRITY_WORDS,
  lastValueText,
  monthCloseFailure,
  reviewQueueText,
  suggestedText,
  uncheckedText,
} from '@capi/shared/month-review'
import type { FixKey } from '@capi/shared/month-review'
import { formatShortDay } from '@capi/shared/period'
import type { IntegrityFindingDto, MonthCloseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { toast } from '#/ui/Toast'
import { Block, Line, Words } from './Lines'
import { openPage, openReviewQueue } from './open'
import { integrityQuery, storeMonth, updateMonthClose } from './queries'

/**
 * What a step left to fix shows in its half panel (#541): each line with
 * where it is fixed. Nothing is fixed here: a key closes the panel and
 * opens the page where it is.
 */
export function FixBody({
  fix,
  review,
}: {
  fix: FixKey
  review: MonthCloseDto
}) {
  switch (fix) {
    case 'imports':
      return <Imports review={review} />
    case 'review_queue':
      return <ReviewQueue review={review} />
    case 'recurring':
      return <Recurring review={review} />
    case 'investments':
      return <Investments review={review} />
    case 'integrity':
      return <Integrity month={review.month} />
  }
}

function Imports({ review }: { review: MonthCloseDto }) {
  const theme = useTheme()
  const { accounts, gaps } = review.imports
  return (
    <>
      {accounts.length === 0 ? (
        <Words>Aucun compte courant ou livret.</Words>
      ) : (
        <Block>
          {accounts.map((account) => {
            const status = importStatus(account)
            return (
              <Line
                key={account.id}
                title={account.name}
                note={status.text}
                noteTone={status.late ? theme.bad : undefined}
              />
            )
          })}
        </Block>
      )}
      {gaps.length > 0 && (
        <Block title="Soldes qui ne se suivent pas">
          {gaps.map((gap) => (
            <Line
              key={`${gap.accountId}-${gap.toDate}`}
              title={gapText(gap)}
              value={formatCents(gap.differenceCents)}
            />
          ))}
        </Block>
      )}
      <Button
        icon={ChevronRight}
        label="Importer un relevé"
        onPress={() => openPage('/import', true)}
      />
    </>
  )
}

function ReviewQueue({ review }: { review: MonthCloseDto }) {
  const { count } = review.reviewQueue
  return (
    <>
      <Words>{reviewQueueText(count)}</Words>
      {count > 0 && (
        <Button
          icon={ChevronRight}
          label="Revoir"
          onPress={() => {
            router.back()
            openReviewQueue(review.month)
          }}
        />
      )}
    </>
  )
}

function Recurring({ review }: { review: MonthCloseDto }) {
  const theme = useTheme()
  const { suggestedCount, priceChanges, chargedAfterEnd } = review.recurring
  const seen = review.acknowledged.includes('recurring')
  // « Vu »: the judgement step ticked from its panel.
  const acknowledge = useMutation({
    mutationFn: () => {
      const others = review.acknowledged.filter((step) => step !== 'recurring')
      return updateMonthClose(review.month, {
        acknowledged: seen ? others : [...others, 'recurring'],
      })
    },
    onSuccess: (data) => {
      storeMonth(data)
      haptic.done()
    },
    onError: (error) => {
      haptic.refused()
      toast({
        text: monthCloseFailure(
          error instanceof ApiError ? error.status : null,
        ),
      })
    },
  })
  const toSubscriptions = () => openPage('/subscriptions', true)
  return (
    <>
      <Words>{suggestedText(suggestedCount)}</Words>
      {chargedAfterEnd.length > 0 && (
        <>
          <Block title="Prélevés après la résiliation" tone={theme.amber}>
            {chargedAfterEnd.map((charge) => (
              <Line
                key={charge.id}
                title={charge.name}
                note={chargedAfterEndText(charge)}
                value={formatCents(charge.amountCents)}
              />
            ))}
          </Block>
          <Words>
            Vérifiez la résiliation auprès du fournisseur, ou réactivez
            l’abonnement s’il continue.
          </Words>
        </>
      )}
      {priceChanges.length > 0 && (
        <Block title="Changements de prix">
          {priceChanges.map((change) => (
            <Line
              key={change.id}
              title={change.name}
              note={
                change.previousAmountCents === null
                  ? `le ${formatShortDay(change.priceChangedOn)}`
                  : `le ${formatShortDay(change.priceChangedOn)}, avant ${formatCents(change.previousAmountCents)}`
              }
              value={formatCents(change.latestAmountCents)}
            />
          ))}
        </Block>
      )}
      {(priceChanges.length > 0 || chargedAfterEnd.length > 0) && (
        <Button
          kind={seen ? 'quiet' : 'solid'}
          icon={Check}
          label={seen ? 'Vu · Annuler' : 'Vu'}
          busy={acknowledge.isPending}
          disabled={review.status === 'closed'}
          onPress={() => acknowledge.mutate()}
        />
      )}
      {(suggestedCount > 0 || chargedAfterEnd.length > 0) && (
        <Button
          kind="quiet"
          icon={ChevronRight}
          label={suggestedCount > 0 ? 'Confirmer' : 'Voir les abonnements'}
          onPress={toSubscriptions}
        />
      )}
    </>
  )
}

function Investments({ review }: { review: MonthCloseDto }) {
  const { accounts } = review.investments
  if (accounts.length === 0)
    return <Words>Chaque placement a une valeur à la fin du mois.</Words>
  return (
    <Block>
      {accounts.map((account) => (
        <Line
          key={account.id}
          title={account.name}
          note={lastValueText(account)}
          label={`${account.name}, ${lastValueText(account)}, ouvrir le compte`}
          onPress={() => openPage(`/accounts/${account.id}`, true)}
        />
      ))}
    </Block>
  )
}

/**
 * « Cohérence des chiffres » (#427): what the stored data says against
 * itself, each finding with its account and day. Read only: a finding is
 * fixed where it belongs, never here, and it never blocks the close.
 */
function Integrity({ month }: { month: string }) {
  const theme = useTheme()
  const integrity = useQuery(integrityQuery(month))
  if (integrity.isPending) return <Words>{INTEGRITY_WORDS.pending}</Words>
  if (!integrity.data)
    return (
      <>
        <Words>{INTEGRITY_WORDS.failed}</Words>
        <Button
          kind="quiet"
          icon={RotateCw}
          label="Réessayer"
          busy={integrity.isFetching}
          onPress={() => void integrity.refetch()}
        />
      </>
    )
  const { checks, findings } = integrity.data
  const unchecked = uncheckedText(checks)
  return (
    <>
      {findings.length === 0 ? (
        <Words>{INTEGRITY_WORDS.fine}</Words>
      ) : (
        <Block>
          {findings.map((finding, index) => (
            <Finding key={index} finding={finding} />
          ))}
        </Block>
      )}
      {unchecked && <Words tone={theme.amber}>{unchecked}</Words>}
      {findings.length > 0 && <Words>{INTEGRITY_WORDS.readOnly}</Words>}
    </>
  )
}

function Finding({ finding }: { finding: IntegrityFindingDto }) {
  const theme = useTheme()
  const subject = findingSubject(finding)
  const title =
    finding.date === null
      ? subject
      : `${subject} · ${formatShortDay(finding.date)}`
  const { accountId } = finding
  return (
    <Line
      title={title}
      note={findingText(finding)}
      value={
        finding.amountCents === null
          ? undefined
          : formatCents(finding.amountCents)
      }
      tone={finding.check === 'owed' ? theme.bad : undefined}
      label={`${title}, ${findingText(finding)}, ouvrir le compte`}
      onPress={
        accountId === null
          ? undefined
          : () => openPage(`/accounts/${accountId}`, true)
      }
    />
  )
}
