import type { ReactNode } from 'react'
import { ArrowRight, HandCoins, Split, X } from 'lucide-react-native'
import type { Sharing } from '@capi/shared/category-sharing'
import type { EditDraft } from '@capi/shared/transaction-draft'
import { counterpartLabel } from '@capi/shared/transaction-labels'
import { draftSplitError } from '@capi/shared/transaction-split'
import type { AccountDto, CategoryDto, TransactionDto } from '#/api/types.gen'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { CategorySharingCard } from '#/owed/CategorySharingCard'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { DetailPage } from './DetailPage'

export type Option = 'counterpart' | 'share' | 'split'

const CARD = { paddingVertical: 6, paddingHorizontal: 14 }
const NONE = 'none'

/**
 * « J’ai payé pour quelqu’un » on money out, « Partager ce revenu » in,
 * « Partager autrement » when its category shares it already (#1879).
 */
export function shareLabel(item: TransactionDto, usual: boolean): string {
  if (item.amountCents >= 0) return 'Partager ce revenu'
  return usual ? 'Partager autrement' : 'J’ai payé pour quelqu’un'
}

/** What the split's line says: its categories, or that it lacks something. */
function splitValue(
  draft: EditDraft,
  item: TransactionDto,
  categories: readonly CategoryDto[],
): string {
  if (draft.splits.length === 0) return 'Non'
  if (draftSplitError(draft.splits, item.amountCents, categories))
    return 'À compléter'
  const names = new Map(categories.map(({ id, name }) => [id, name]))
  return [
    ...new Set(draft.splits.map((part) => names.get(part.categoryId) ?? '…')),
  ].join(', ')
}

/** Its card above says who, when its category shares it (#1879). */
function ShareRow({
  item,
  sharing: { usual, share, by },
  onOpen,
}: {
  item: TransactionDto
  sharing: Sharing
  onOpen: () => void
}) {
  const theme = useTheme()
  if (usual && by === 'mine') return null
  const names = usual ? [] : share.people.map(({ name }) => name)
  return (
    <ValueRow
      icon={HandCoins}
      color={theme.chart2}
      label={shareLabel(item, usual !== null)}
      value={names.join(', ')}
      onPress={onOpen}
    />
  )
}

/**
 * What only an operation that exists has (#398): its other account, who
 * shares it, its split. Each line opens its page; nothing is saved before
 * « Enregistrer » (#435).
 */
export function OptionRows({
  item,
  draft,
  categories,
  accounts,
  sharing,
  more,
  onMine,
  onOpen,
}: {
  /** The operation as the fields have it now (kind, amount). */
  item: TransactionDto
  draft: EditDraft
  categories: readonly CategoryDto[]
  accounts: readonly AccountDto[]
  /** Who shares it now, whoever decided; null, « Remboursements » is off. */
  sharing: Sharing | null
  /** « Abonnement » and « Enveloppe », when they apply. */
  more: ReactNode
  /** « Juste pour moi » (#1879), in a category always shared. */
  onMine: (mine: boolean) => void
  onOpen: (option: Option) => void
}) {
  const theme = useTheme()
  const split = draft.splits.length > 0
  const out = item.amountCents < 0
  // An expense he paid, or an income partly someone else's (#950).
  const shareable =
    sharing !== null &&
    item.accountId !== null &&
    !split &&
    ((item.kind === 'expense' && out) || (item.kind === 'income' && !out))
  const usual = sharing?.usual ?? null
  const other = accounts.find(({ id }) => id === draft.counterpartAccountId)
  const card = (
    <Card style={CARD}>
      {item.kind === 'transfer' && (
        <ValueRow
          icon={ArrowRight}
          color={theme.muted}
          label={counterpartLabel(item)}
          value={other?.name ?? (draft.counterpartAccountId ? '…' : 'Choisir')}
          onPress={() => onOpen('counterpart')}
        />
      )}
      {shareable && (
        <ShareRow
          item={item}
          sharing={sharing}
          onOpen={() => onOpen('share')}
        />
      )}
      <ValueRow
        icon={Split}
        color={theme.primary}
        label={split ? 'Répartition' : 'Répartir'}
        value={splitValue(draft, item, categories)}
        onPress={() => onOpen('split')}
      />
      {more}
    </Card>
  )
  if (!sharing || !usual) return card
  return (
    <>
      <CategorySharingCard
        totalCents={Math.abs(item.amountCents)}
        sharing={sharing}
        onMine={onMine}
      />
      {card}
    </>
  )
}

/** The owner's other account a transfer goes to or comes from (#296). */
export function CounterpartPage({
  title,
  item,
  value,
  accounts,
  onBack,
  onPick,
}: {
  /** The page's name, « Vers » or « Depuis » by default. */
  title?: string
  item: Pick<TransactionDto, 'accountId' | 'amountCents'>
  value: string | null
  accounts: readonly AccountDto[]
  onBack: () => void
  onPick: (accountId: string | null) => void
}) {
  const theme = useTheme()
  const others = accounts.filter(
    ({ id, archivedAt }) =>
      id !== item.accountId && (!archivedAt || id === value),
  )
  return (
    <DetailPage title={title ?? counterpartLabel(item)} onBack={onBack}>
      <T size={16.5} color={theme.muted}>
        {item.amountCents < 0
          ? 'Le compte où cet argent est allé.'
          : 'Le compte d’où vient cet argent.'}{' '}
        Un virement vers un placement compte dans son montant investi.
      </T>
      <Card style={{ padding: 7 }}>
        <ChoiceRows
          value={value ?? NONE}
          onChange={(id) => onPick(id === NONE ? null : id)}
          options={[
            ...others.map(({ id, name, type }) => ({
              value: id,
              label: name,
              icon: ACCOUNT_ICONS[type].icon,
              color: theme[ACCOUNT_ICONS[type].tone],
            })),
            { value: NONE, label: 'Aucun', icon: X, color: theme.muted },
          ]}
        />
      </Card>
    </DetailPage>
  )
}
