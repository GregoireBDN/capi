import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Hourglass, UsersRound } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useBudgetMonth } from '#/budget/month'
import { openSharedLine } from '#/budget/open'
import { leaveSharedBudget } from '#/budget/shared-queries'
import { SharedBudget } from '#/budget/SharedBudget'
import { confirmRemove } from '#/budget/use-plan'
import { haptic } from '#/lib/haptics'
import { sharedBudgetsQuery, sharedMonthQuery, useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { radii } from '#/lib/tokens'

const BACK = { label: 'Budget', href: '/budget' } as const

/**
 * « Avec Alex »: a shared budget as a page of its own (#1267), in the month
 * the Budget page shows. Off with its module, like the section it comes from.
 */
export default function SharedBudgetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const on = useModules()('shared-budget')
  return on ? <SharedBudgetPage id={id} /> : <ToCome path="/budget" />
}

function SharedBudgetPage({ id }: { id: string }) {
  const theme = useTheme()
  const month = useBudgetMonth()
  const read = useQuery(sharedMonthQuery(id, month))
  const list = useQuery(sharedBudgetsQuery)
  const [leaving, setLeaving] = useState(false)
  const data = read.data
  if (read.isError && !data)
    return (
      <LoadError
        error={read.error}
        busy={read.isFetching}
        onRetry={() => void read.refetch()}
      />
    )
  const waiting =
    list.data?.budgets.find((budget) => budget.id === id)?.state === 'waiting'
  const leave = () => {
    setLeaving(true)
    leaveSharedBudget(id)
      .then(() => {
        haptic.done()
        router.dismissTo(BACK.href)
        toast({ text: 'Budget commun quitté' })
      })
      .catch((why: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(why))
        setLeaving(false)
      })
  }
  return (
    <Screen>
      <PageHeader
        title={data ? `Avec ${data.partnerName}` : '…'}
        icon={UsersRound}
        back={BACK}
      />
      {!data && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {data && waiting && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Hourglass size={18} color={theme.muted} />
          <T size={16.5} color={theme.muted}>
            {`En attente de ${data.partnerName}`}
          </T>
        </View>
      )}
      {data && (
        <SharedBudget
          data={data}
          onOpenLine={(line) =>
            openSharedLine({ budget: id, month, line: line.id })
          }
          onAddLine={() => openSharedLine({ budget: id, month })}
        />
      )}
      {data && (
        <Button
          kind="danger"
          label="Quitter le budget commun"
          busy={leaving}
          onPress={() =>
            confirmRemove({
              title: 'Quitter le budget commun ?',
              message: `Tes données restent à toi. L’historique reste à ${data.partnerName}.`,
              confirm: 'Quitter',
              remove: leave,
            })
          }
        />
      )}
    </Screen>
  )
}
