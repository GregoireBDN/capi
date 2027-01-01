import { accountState } from '@capi/shared/statement-year'
import type { AccountState } from '@capi/shared/statement-year'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronRight } from 'lucide-react-native'
import { View } from 'react-native'
import { balanceHistoryQuery } from '#/accounts/queries'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { AddPill } from '#/ui/AddPill'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import type { Group } from './AccountMonths'

/**
 * The bank accounts of Relevés, a card each (#1650), the web's own: « À
 * jour » with a tick, or what it lacks in amber with « Ajouter ». A card
 * opens the account's page.
 */
export function AccountCards({
  groups,
  today,
  busy,
  onOpen,
  onAdd,
}: {
  groups: readonly Group[]
  today: string
  /** A file is being read: no other meanwhile. */
  busy: boolean
  onOpen: (accountId: string) => void
  /** Files picked for this account; undefined when it takes none. */
  onAdd: (accountId: string) => (() => void) | undefined
}) {
  return (
    <View style={{ gap: 14 }}>
      {groups.map((group) => (
        <AccountCard
          key={group.id}
          group={group}
          today={today}
          busy={busy}
          onOpen={() => onOpen(group.id)}
          onAdd={onAdd(group.id)}
        />
      ))}
    </View>
  )
}

/** How many times the account's balances do not follow on. */
function useGapCount(group: Group): number {
  const imported = group.imports.some(({ status }) => status === 'committed')
  const history = useQuery({
    ...balanceHistoryQuery(group.id),
    enabled: imported,
  })
  return imported ? (history.data?.gaps.length ?? 0) : 0
}

function AccountCard({
  group,
  today,
  busy,
  onOpen,
  onAdd,
}: {
  group: Group
  today: string
  busy: boolean
  onOpen: () => void
  onAdd?: () => void
}) {
  const theme = useTheme()
  const icon = ACCOUNT_ICONS[group.type]
  const state = accountState(group, today, useGapCount(group))
  const adds = state.asks && onAdd
  return (
    <Card
      style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}
    >
      <Press
        sink={0.98}
        accessibilityLabel={`${group.name}, ${state.words}, voir les relevés`}
        onPress={onOpen}
        style={{
          flex: 1,
          minHeight: 70,
          gap: 13,
          paddingVertical: 12,
          paddingLeft: 16,
          paddingRight: adds ? 8 : 0,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={icon.icon} color={theme[icon.tone]} solid size={44} />
        <View style={{ flex: 1, gap: 1 }}>
          <T weight={600} numberOfLines={1}>
            {group.name}
          </T>
          <T
            size={16.5}
            color={state.tone === 'late' ? theme.amber : theme.muted}
            numberOfLines={2}
          >
            {state.words}
          </T>
        </View>
        {!adds && <Mark tone={state.tone} />}
      </Press>
      {adds && (
        <AddPill
          label={`Ajouter un relevé à ${group.name}`}
          disabled={busy}
          onPress={onAdd}
        />
      )}
    </Card>
  )
}

/** A tick once up to date; else that the card opens something to look at. */
function Mark({ tone }: Pick<AccountState, 'tone'>) {
  const theme = useTheme()
  if (tone !== 'good') return <ChevronRight size={20} color={theme.muted} />
  return (
    <View
      style={{
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Check size={17} color={theme.onPrimary} strokeWidth={3} />
    </View>
  )
}
