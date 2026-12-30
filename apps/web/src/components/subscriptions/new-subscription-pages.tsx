import { OptionRow } from '@capi/ui'
import type { CategoryDto } from '#/api/types.gen'
import { CategoryPicker } from '#/components/categories'
import { SheetScroll } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import { planPeriod, withPayment } from '@capi/shared/new-subscription'
import type { PayPeriod } from '@capi/shared/subscription-follow'
import type { NewSubscription } from './use-new-subscription'
import type { NewSubscriptionPage } from './NewSubscriptionRows'
import { PaymentPicker } from './PaymentPicker'
import { PeriodList } from './PeriodList'
import { SharePage } from './SharePage'
import type { Choices } from './use-choices'

interface PageProps {
  draft: NewSubscription
  change: (patch: Partial<NewSubscription>) => void
  choices: Choices
  categories: readonly CategoryDto[]
  today: string
  isMobile: boolean
  /** A plan change is never paid upfront. */
  changing: boolean
  /** A period picked: it says which page comes next. */
  onPeriod: (period: PayPeriod) => void
  /** ‹ back to the form. */
  toForm: () => void
}

/** Changes the draft, then goes back to the form. */
function pick(
  { change, toForm }: PageProps,
  patch: Partial<NewSubscription>,
): void {
  change(patch)
  toForm()
}

function AccountPage(props: PageProps) {
  const { accounts, account } = props.choices
  return (
    <SheetScroll className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="radiogroup"
        aria-label="Compte"
        className="card-surface rounded-card overflow-hidden py-1.5"
      >
        {accounts.map((one) => (
          <OptionRow
            key={one.id}
            tone="tint"
            selected={one.id === account?.id}
            label={one.name}
            onClick={() => pick(props, { accountId: one.id })}
          />
        ))}
      </div>
    </SheetScroll>
  )
}

function CategoryPage(props: PageProps) {
  const { category } = props.choices
  return (
    <CategoryPicker
      categories={props.categories}
      kinds={['expense']}
      value={category?.id ?? null}
      autoFocusSearch={!props.isMobile}
      onPick={(categoryId) => pick(props, { categoryId })}
      none={{
        label: 'Sans catégorie',
        selected: !category,
        onPick: () => pick(props, { categoryId: '' }),
      }}
    />
  )
}

/** The page of « Nouvel abonnement » shown in its form's place, if any. */
export function pageOf(
  page: NewSubscriptionPage | null,
  props: PageProps,
): HalfSheetPage | undefined {
  const { draft, change, choices, today, toForm: onBack } = props
  switch (page) {
    case null:
      return undefined
    case 'rhythm':
      return {
        title: 'Rythme',
        onBack,
        content: (
          <SheetScroll className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <PeriodList
              value={planPeriod(draft)}
              amountCents={
                draft.payment ? -draft.payment.amountCents : undefined
              }
              offered={props.changing ? ['weekly', 'monthly'] : undefined}
              onPick={props.onPeriod}
            />
          </SheetScroll>
        ),
      }
    case 'payment':
      return {
        title: 'Quel paiement ?',
        onBack,
        tall: true,
        content: (
          <PaymentPicker
            value={draft.payment}
            today={today}
            onPick={(payment) =>
              // The period was just chosen: it wins over the suggestion.
              pick(props, {
                ...withPayment(draft, payment),
                termMonths: draft.termMonths,
              })
            }
          />
        ),
      }
    case 'account':
      return {
        title: 'Compte',
        onBack,
        content: <AccountPage {...props} />,
      }
    case 'category':
      return {
        title: 'Catégorie',
        onBack,
        tall: true,
        content: <CategoryPage {...props} />,
      }
    case 'share':
      return {
        title: 'Partager',
        onBack,
        content: (
          <SharePage
            draft={draft}
            contacts={choices.contacts ?? []}
            onChange={change}
            onDone={onBack}
          />
        ),
      }
  }
}
