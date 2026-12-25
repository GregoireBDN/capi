import { useIsMobile } from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { parseEurosToCents } from '@capi/shared/amounts'
import { HalfFormSheet, useWhileOpen } from '#/components/sheets'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import {
  isIncomplete,
  ownPartCents,
  planFigures,
  shareOf,
  shareWrong,
} from '@capi/shared/new-subscription'
import { useNewSubscription } from './use-new-subscription'
import type { Rhythm } from '@capi/shared/new-subscription'
import type { NewSubscription } from './use-new-subscription'
import { pageOf } from './new-subscription-pages'
import { ChargeRows, PaymentRowCard } from './NewSubscriptionRows'
import type { NewSubscriptionPage } from './NewSubscriptionRows'
import {
  PlanAmountInput,
  PlanCard,
  PlanFigure,
  PlanNameInput,
} from './PlanCard'
import { PrepaidTermControl } from './PrepaidTermControl'
import { useChoices } from './use-choices'
import { useSaveSubscription } from './use-save-subscription'

interface FormProps {
  draft: NewSubscription
  change: (patch: Partial<NewSubscription>) => void
  item: RecurringItemDto | null
  today: string
}

/** What the card says of the draft; null before there is an amount. */
function figuresOf(draft: NewSubscription, today: string) {
  const { payment, rhythm, termMonths } = draft
  const prepaid = rhythm === 'prepaid'
  const amountCents = prepaid
    ? -(payment?.amountCents ?? 0)
    : (parseEurosToCents(draft.amount) ?? 0)
  if (amountCents <= 0) return null
  const from = prepaid ? payment!.bookingDate : draft.startsOn || today
  return planFigures({ rhythm, amountCents, termMonths, from, today })
}

/** The line under the price: the payment, the old price, the owner's part. */
function noteOf(
  draft: NewSubscription,
  item: RecurringItemDto | null,
  today: string,
): ReactNode {
  const { payment, rhythm } = draft
  if (rhythm === 'prepaid') {
    return (
      payment &&
      `Payé ${formatCents(-payment.amountCents)} le ${formatDayMonth(payment.bookingDate, today)}`
    )
  }
  const amountCents = parseEurosToCents(draft.amount) ?? 0
  if (item) {
    return (
      amountCents !== item.typicalAmountCents && (
        <>
          Avant <s>{formatCents(item.typicalAmountCents)}</s>
        </>
      )
    )
  }
  const share = shareOf(draft)
  if (!share || amountCents <= 0 || shareWrong(draft)) return null
  return `Ma part ${formatCents(ownPartCents(amountCents, share))}`
}

/** The card, its name and (unless a payment sets it) its amount typed. */
function DraftCard({ draft, change, item, today }: FormProps) {
  const { rhythm } = draft
  const prepaid = rhythm === 'prepaid'
  const figures = figuresOf(draft, today)
  return (
    <PlanCard
      markName={draft.name.trim() || '?'}
      name={
        <PlanNameInput
          value={draft.name}
          onChange={(name) => change({ name })}
        />
      }
      figure={
        !prepaid ? (
          <PlanAmountInput
            value={draft.amount}
            onChange={(amount) => change({ amount })}
            unit={rhythm === 'weekly' ? 'semaine' : 'mois'}
          />
        ) : figures ? (
          <PlanFigure figures={figures} />
        ) : (
          <p className="text-[17px] font-medium">Quel paiement ?</p>
        )
      }
      figures={figures}
      rhythm={rhythm}
      paid={noteOf(draft, item, today)}
      today={today}
    />
  )
}

/**
 * « Nouvel abonnement » (#1263): the one half panel to follow a
 * subscription, in the look of its editor (#1253). Its card holds the name
 * and the price; its row « Rythme » opens how it is paid. By hand
 * before its first charge (#914): that day, the account, the category, a
 * share, a credit left. Paid upfront (#314): the payment, then the term.
 * With `item`, the same panel is « Changer d'offre ». An expense followed
 * from its editor gets the same card (`FollowScreen`).
 */
export function AddSubscriptionSheet({
  open,
  onOpenChange,
  today,
  categories,
  item: opened = null,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  today: string
  categories: readonly CategoryDto[]
  /** Changing this subscription's plan; null adds one. */
  item?: RecurringItemDto | null
}) {
  const id = useId()
  const isMobile = useIsMobile()
  const item = useWhileOpen(open, opened)
  const changing = item !== null
  const { draft, change } = useNewSubscription(open, item, today)
  const [page, setPage] = useState<NewSubscriptionPage | null>(null)
  useEffect(() => {
    if (open) setPage(null)
  }, [open])
  const choices = useChoices({ draft, enabled: open && !changing, categories })
  const { save, pending } = useSaveSubscription(
    {
      draft,
      item,
      today,
      accountId: choices.account?.id ?? '',
      categoryId: choices.category?.id ?? null,
    },
    () => onOpenChange(false),
  )
  const prepaid = draft.rhythm === 'prepaid'

  function changeRhythm(rhythm: Rhythm) {
    change({ rhythm })
    // Nothing to say before its payment is known.
    setPage(rhythm === 'prepaid' && !draft.payment ? 'payment' : null)
  }

  return (
    <HalfFormSheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={changing ? 'Changer d’offre' : 'Nouvel abonnement'}
      description="Son nom, son prix et son rythme."
      disabled={
        isIncomplete(draft) || (!changing && !prepaid && !choices.account)
      }
      loading={pending}
      onSubmit={save}
      page={pageOf(page, {
        toForm: () => setPage(null),
        draft,
        change,
        choices,
        categories,
        today,
        isMobile,
        changing,
        onRhythm: changeRhythm,
      })}
    >
      <DraftCard draft={draft} change={change} item={item} today={today} />
      {prepaid ? (
        <>
          <PaymentRowCard draft={draft} onOpen={setPage} />
          {draft.payment && (
            <PrepaidTermControl
              value={draft.termMonths}
              onChange={(termMonths) => change({ termMonths })}
              amountCents={-draft.payment.amountCents}
            />
          )}
        </>
      ) : (
        <>
          <ChargeRows
            id={id}
            draft={draft}
            changing={changing}
            today={today}
            account={choices.account}
            category={choices.category}
            contacts={choices.contacts}
            onChange={change}
            onOpen={setPage}
          />
        </>
      )}
    </HalfFormSheet>
  )
}
