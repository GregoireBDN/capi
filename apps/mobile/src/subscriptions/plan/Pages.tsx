import type {
  NewSubscription,
  PlanCadence,
} from '@capi/shared/new-subscription'
import { DayCard } from '#/ui/DayGrid'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { CategoryPicker } from '#/ui/CategoryPicker'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { T } from '#/ui/T'
import { cadenceOf, RHYTHMS } from './choices'
import type { Choices, Page } from './choices'

interface PageProps {
  draft: NewSubscription
  choices: Choices
  /** A plan change: no account, no category, never paid upfront. */
  changing: boolean
  today: string
  onChange: (patch: Partial<NewSubscription>) => void
  /** Changes the draft, then goes back to the form. */
  onPick: (patch: Partial<NewSubscription>) => void
  onBack: () => void
}

const BACK = 'Retour à l’abonnement'

/** Charged every month or every week. */
function RhythmPage({ draft, changing, onPick, onBack }: PageProps) {
  const theme = useTheme()
  return (
    <DetailPage title="Rythme" back={BACK} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows<PlanCadence>
          value={cadenceOf(draft)}
          onChange={(next) => onPick({ rhythm: next })}
          options={(['monthly', 'weekly'] as const).map((value) => ({
            value,
            label: RHYTHMS[value],
          }))}
        />
      </Card>
      {!changing && (
        <T size={16} color={theme.muted}>
          Payé une fois par an ? Ouvre son paiement dans Opérations, puis «
          Abonnement ».
        </T>
      )}
    </DetailPage>
  )
}
/** The first charge, or the day the new plan starts. */
function DayPage({ draft, changing, today, onChange, onBack }: PageProps) {
  return (
    <DetailPage
      title={changing ? 'À partir du' : 'Premier prélèvement'}
      back={BACK}
      onBack={onBack}
    >
      <DayCard
        value={draft.startsOn}
        today={today}
        min={today}
        onPick={(startsOn) => onChange({ startsOn })}
      />
    </DetailPage>
  )
}
/** The bank account it is charged to. */
function AccountPage({ choices, onPick, onBack }: PageProps) {
  return (
    <DetailPage title="Compte" back={BACK} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={choices.account?.id ?? null}
          onChange={(accountId) => onPick({ accountId })}
          options={choices.accounts.map(({ id, name }) => ({
            value: id,
            label: name,
          }))}
        />
      </Card>
    </DetailPage>
  )
}
/** Its category; none unless chosen (#1772). */
function CategoryPage({ choices, onPick, onBack }: PageProps) {
  return (
    <DetailPage title="Catégorie" back={BACK} onBack={onBack}>
      <CategoryPicker
        categories={choices.categories}
        kinds={['expense']}
        value={choices.category?.id ?? null}
        none={{
          chosen: !choices.category,
          onPick: () => onPick({ categoryId: '' }),
        }}
        onPick={({ id }) => onPick({ categoryId: id })}
      />
    </DetailPage>
  )
}

/** The page of « Nouvel abonnement » shown beside its form. */
export function PlanPage({ page, ...props }: PageProps & { page: Page }) {
  if (page === 'rhythm') return <RhythmPage {...props} />
  if (page === 'day') return <DayPage {...props} />
  if (page === 'account') return <AccountPage {...props} />
  return <CategoryPage {...props} />
}
