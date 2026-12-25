import { currentMonth, ofMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { keptSince } from '@capi/shared/offline-figures'
import type { KeptBalance } from '@capi/shared/offline-figures'
import { Plus, RotateCw } from 'lucide-react-native'
import { View } from 'react-native'
import { BudgetRow } from '#/home/Budgets'
import type { KeptLists } from '#/lib/offline/phone'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { ErrorScreen } from '#/ui/ErrorScreen'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { Pending } from './Pending'

type Figures = NonNullable<KeptLists['figures']>

const balance = (cents: number | null): string =>
  cents === null ? '—' : formatWholeEuros(cents)

/**
 * « Accueil » without a network (#1353, the owner's « Trois boutons,
 * l'essentiel »): the checking accounts' balances as they were last read,
 * what waits, the tracked budgets. A tap on a budget adds an expense in it.
 */
export function OfflineHome({
  figures,
  waiting,
  onAdd,
}: {
  figures: Figures | undefined
  /** How many entries wait on the phone. */
  waiting: number
  onAdd: (categoryId?: string) => void
}) {
  const accounts = figures?.accounts ?? []
  const budgets = figures?.budgets ?? []
  return (
    <>
      {figures && accounts.length > 0 && (
        <Balances accounts={accounts} at={figures.at} />
      )}
      <Pending />
      {figures && budgets.length > 0 && (
        <View style={{ gap: 11 }}>
          <SectionTitle
            // Under a balance, which already says when.
            note={accounts.length === 0 ? keptSince(figures.at) : undefined}
          >
            {figures.month === currentMonth()
              ? 'Budgets suivis'
              : `Budgets ${ofMonth(figures.month)}`}
          </SectionTitle>
          {budgets.map((line) => (
            <BudgetRow
              key={line.categoryId}
              line={line}
              onPress={() => onAdd(line.categoryId)}
            />
          ))}
        </View>
      )}
      {waiting + accounts.length + budgets.length === 0 && (
        <T style={{ textAlign: 'center' }}>Rien à montrer sans réseau</T>
      )}
    </>
  )
}

/** The first checking account in large, the others a line each under it. */
function Balances({ accounts, at }: { accounts: KeptBalance[]; at: number }) {
  const theme = useTheme()
  const [first, ...others] = accounts
  return (
    <View style={{ gap: 6, paddingHorizontal: 5 }}>
      <T size={16.5} color={theme.muted} numberOfLines={1}>
        {first.name}{' '}
        <T size={16.5} weight={600} color={theme.primary}>
          {keptSince(at)}
        </T>
      </T>
      <BigFigure value={balance(first.balanceCents)} />
      {others.map((account) => (
        <View
          key={account.id}
          accessible
          style={{ flexDirection: 'row', gap: 12 }}
        >
          <T color={theme.muted} numberOfLines={1} style={{ flex: 1 }}>
            {account.name}
          </T>
          <T weight={600} tabular>
            {balance(account.balanceCents)}
          </T>
        </View>
      ))}
    </View>
  )
}

/**
 * Nothing was kept (the phone could not read its files): « Hors ligne »,
 * with trying again and noting an expense all the same.
 */
export function NothingKept({
  asking,
  onRetry,
  onAdd,
}: {
  asking: boolean
  onRetry: () => void
  onAdd: () => void
}) {
  return (
    <ErrorScreen kind="offline">
      <Button
        label="Réessayer"
        icon={RotateCw}
        busy={asking}
        onPress={onRetry}
      />
      <Button kind="quiet" icon={Plus} label="Ajouter" onPress={onAdd} />
    </ErrorScreen>
  )
}
