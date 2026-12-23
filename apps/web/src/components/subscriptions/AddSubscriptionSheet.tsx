import { useIsMobile } from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import type { CategoryDto, RecurringItemDto } from '#/api/types.gen'
import { parseEurosToCents } from '#/components/amount'
import { HalfFormSheet, useWhileOpen } from '#/components/sheets'
import { formatCents } from '#/lib/money'
import { ChargesStrip, planCharges } from './ChargesStrip'
import { formatDayMonth } from './format'
import {
  isIncomplete,
  planFigures,
  shareOf,
  useNewSubscription,
} from './new-subscription'
import type { NewSubscription, Rhythm } from './new-subscription'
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
import { RhythmSwitch } from './RhythmSwitch'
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

/** The card, its name and (unless a payment sets it) its amount typed. */
function DraftCard({ draft, change, item, today }: FormProps) {
  const { payment, rhythm } = draft
  const prepaid = rhythm === 'prepaid'
  const figures = figuresOf(draft, today)
  const samePrice = parseEurosToCents(draft.amount) === item?.typicalAmountCents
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
      paid={
        prepaid && payment ? (
          `Payé ${formatCents(-payment.amountCents)} le ${formatDayMonth(payment.bookingDate, today)}`
        ) : item && !samePrice ? (
          <>
            Avant <s>{formatCents(item.typicalAmountCents)}</s>
          </>
        ) : undefined
      }
      today={today}
    />
  )
}

/**
 * The next charges as bars (#914), once they are not all the same: a credit
 * used up, a contact's part, a plan dated back.
 */
function DraftCharges({ draft, item, today }: Omit<FormProps, 'change'>) {
  const part = item ? item.share : shareOf(draft)
  const charges = planCharges({
    amountCents: parseEurosToCents(draft.amount) ?? 0,
    creditCents: parseEurosToCents(draft.credit) ?? 0,
    cadence: draft.rhythm === 'weekly' ? 'weekly' : 'monthly',
    startsOn: draft.startsOn || today,
    share: part && {
      bps: part.bps ?? null,
      amountCents: part.amountCents ?? null,
    },
    today,
  })
  const plain = charges.every(
    (charge) =>
      !charge.past && charge.creditCents === 0 && charge.shareCents === 0,
  )
  return plain ? null : <ChargesStrip charges={charges} today={today} />
}

/**
 * « Nouvel abonnement » (#1263): the one half panel to follow a
 * subscription, in the look of its editor (#1253). Its card holds the name
 * and the price; « Mois · Semaine · D'avance » says how it is paid. By hand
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
    if (rhythm === 'prepaid' && !draft.payment) setPage('payment')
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
      })}
    >
      <DraftCard draft={draft} change={change} item={item} today={today} />
      <RhythmSwitch
        value={draft.rhythm}
        onChange={changeRhythm}
        prepaid={!changing}
      />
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
          <DraftCharges draft={draft} item={item} today={today} />
        </>
      )}
    </HalfFormSheet>
  )
}
