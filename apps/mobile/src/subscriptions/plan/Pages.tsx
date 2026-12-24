import DateTimePicker from '@react-native-community/datetimepicker'
import { X } from 'lucide-react-native'
import { Platform } from 'react-native'
import { pickableCategories } from '@capi/shared/categories'
import type {
  NewSubscription,
  PlanCadence,
} from '@capi/shared/new-subscription'
import { formatDayMonth } from '@capi/shared/recurring'
import { fromLocalDate, toLocalDate } from '#/lib/days'
import { categoryIcon } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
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
const NONE = 'none'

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
          Payé d’avance pour plusieurs mois ? Ouvrez son paiement dans
          Opérations, puis « Payé d’avance ».
        </T>
      )}
    </DetailPage>
  )
}
/** The first charge, or the day the new plan starts. */
function DayPage({ draft, changing, today, onChange, onBack }: PageProps) {
  const theme = useTheme()
  return (
    <DetailPage
      title={changing ? 'À partir du' : 'Premier prélèvement'}
      back={BACK}
      onBack={onBack}
    >
      {Platform.OS === 'web' ? (
        <T color={theme.muted}>{formatDayMonth(draft.startsOn, today)}</T>
      ) : (
        <Card style={{ padding: 8 }}>
          <DateTimePicker
            mode="date"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            locale="fr-FR"
            accentColor={theme.primary}
            themeVariant={theme.dark ? 'dark' : 'light'}
            minimumDate={toLocalDate(today)}
            value={toLocalDate(draft.startsOn)}
            onChange={(event, date) => {
              if (event.type === 'set' && date)
                onChange({ startsOn: fromLocalDate(date) })
            }}
          />
        </Card>
      )}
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
/** Its category; « Abonnements » unless chosen. */
function CategoryPage({ choices, onPick, onBack }: PageProps) {
  const theme = useTheme()
  return (
    <DetailPage title="Catégorie" back={BACK} onBack={onBack}>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={choices.category?.id ?? NONE}
          onChange={(id) => onPick({ categoryId: id === NONE ? '' : id })}
          options={[
            ...pickableCategories(
              choices.categories,
              choices.category?.id ?? '',
            )
              .filter(({ kind }) => kind === 'expense')
              .map(({ id, name, icon, color }) => ({
                value: id,
                label: name,
                icon: categoryIcon(icon),
                color: color ?? theme.muted,
              })),
            {
              value: NONE,
              label: 'Sans catégorie',
              icon: X,
              color: theme.muted,
            },
          ]}
        />
      </Card>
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
