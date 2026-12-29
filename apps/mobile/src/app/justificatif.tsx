import { formatShortDay } from '@capi/shared/statements'
import { currentDay } from '@capi/shared/calendar'
import { displayLabel } from '@capi/shared/transaction-labels'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { ArrowRightLeft, Search } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { SEARCH_PAUSE_MS } from '@capi/shared/search-everything'
import { transactionsControllerList } from '#/api/sdk.gen'
import { PanelPage } from '#/budget/PanelPage'
import { operationAsked } from '#/filing/ask-operation'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { dataOf } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Amount } from '#/ui/Amount'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'

const SHOWN = 30

/**
 * The operation a receipt goes with (#1640), a half panel: the last
 * expenses, or those whose name holds what is typed.
 */
export default function ReceiptOperation() {
  const theme = useTheme()
  const [picked] = useState(operationAsked)
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQ(typed.trim()), SEARCH_PAUSE_MS)
    return () => clearTimeout(timer)
  }, [typed])
  const found = useQuery({
    queryKey: ['transactions', 'receipt', q],
    queryFn: () =>
      dataOf(
        transactionsControllerList<true>({
          query: {
            kind: 'expense',
            sort: 'date_desc',
            page: 1,
            limit: SHOWN,
            ...(q && { q }),
          },
        }),
      ),
    placeholderData: keepPreviousData,
    staleTime: 0,
  })
  const items = found.data?.items ?? []
  const thisYear = currentDay().slice(0, 4)
  return (
    <Sheet>
      <PanelPage title="Quelle opération ?">
        <TextField
          icon={Search}
          label="Rechercher"
          value={typed}
          onChange={setTyped}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          maxLength={200}
        />
        {found.isError && (
          <LoadError
            error={found.error}
            busy={found.isFetching}
            onRetry={() => void found.refetch()}
          />
        )}
        {found.data && items.length === 0 && (
          <T
            size={16.5}
            color={theme.muted}
            style={{ textAlign: 'center', paddingVertical: 30 }}
          >
            Rien trouvé
          </T>
        )}
        {items.length > 0 && (
          <Card style={{ paddingVertical: 4 }}>
            {items.map((item) => (
              <Row
                key={item.id}
                leading={
                  <Disc
                    icon={
                      item.category
                        ? categoryIcon(item.category.icon)
                        : ArrowRightLeft
                    }
                    color={item.category?.color ?? theme.muted}
                    size={40}
                  />
                }
                title={displayLabel(item)}
                subtitle={formatShortDay(item.bookingDate, thisYear)}
                amount={<Amount cents={item.amountCents} size={18} />}
                onPress={() => {
                  haptic.choice()
                  picked?.(item)
                  router.back()
                }}
              />
            ))}
          </Card>
        )}
      </PanelPage>
    </Sheet>
  )
}
