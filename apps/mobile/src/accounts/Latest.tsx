import { groupByDay } from '@capi/shared/transaction-changes'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { LucideIcon } from 'lucide-react-native'
import { ArrowRightLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { categoriesQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { DayCard } from '#/operations/OperationsList'
import type { RowsLook } from '#/operations/OperationsList'
import { operationsQuery } from '#/operations/queries'
import { rowActions } from '#/operations/row-actions'
import { AddPill } from '#/ui/AddPill'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { openOperations } from './open'
import { radii } from '#/lib/tokens'

/**
 * An account's latest operations by day, as on Opérations: a row opens its
 * panel. « Voir › » leads to Opérations filtered on the account.
 */
export function Latest({
  account,
  title = 'Opérations',
  count,
  everyDate = false,
  empty,
  emptyIcon = ArrowRightLeft,
  onAdd,
  children,
}: {
  account: AccountDto
  title?: string
  /** Rows shown at most. */
  count: number
  /** « Voir › » shows every date, not the month Opérations opens on. */
  everyDate?: boolean
  /** « Pas encore d’opération ». */
  empty: string
  emptyIcon?: LucideIcon
  /** A « + » after « Voir › »: an operation typed by hand. */
  onAdd?: () => void
  /** The key of the empty state. */
  children?: ReactNode
}) {
  const theme = useTheme()
  const isOn = useModules()
  const categories = useQuery(categoriesQuery).data
  const list = useInfiniteQuery(
    operationsQuery({ accountId: account.id }, 'date_desc'),
  )
  const items = useMemo(
    () => (list.data?.pages[0]?.items ?? []).slice(0, count),
    [list.data, count],
  )
  const groups = useMemo(() => groupByDay(items), [items])
  const look: RowsLook = useMemo(
    () => ({
      reviewing: false,
      // « Samedi 28 nov. » when they span months, never two « 28 ».
      manyMonths:
        new Set(items.map((item) => item.bookingDate.slice(0, 7))).size > 1,
      dated: false,
      accountTypes: new Map([[account.id, account.type]]),
      isOn,
    }),
    [items, account.id, account.type, isOn],
  )
  const actions = useMemo(() => rowActions(categories ?? []), [categories])

  return (
    <View style={{ gap: 10 }}>
      <SectionTitle
        onOpen={
          items.length > 0
            ? () => openOperations(account.id, everyDate)
            : undefined
        }
        end={
          onAdd &&
          items.length > 0 && (
            <AddPill iconOnly label="Ajouter une opération" onPress={onAdd} />
          )
        }
      >
        {title}
      </SectionTitle>
      {list.isPending ? (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 140,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ) : list.isError && !list.data ? (
        <View style={{ gap: 10 }}>
          <T color={theme.muted}>Opérations pas chargées</T>
          <Button
            kind="quiet"
            label="Réessayer"
            busy={list.isFetching}
            onPress={() => void list.refetch()}
          />
        </View>
      ) : groups.length === 0 ? (
        <EmptyState icon={emptyIcon} title={empty}>
          {children}
        </EmptyState>
      ) : (
        // The last day's card keeps no room under it.
        <View style={{ marginBottom: -22 }}>
          {groups.map((group) => (
            <DayCard
              key={group.date}
              group={group}
              look={look}
              actions={actions}
            />
          ))}
        </View>
      )}
    </View>
  )
}
