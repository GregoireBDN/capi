import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { PiggyBank, Plus, Shield } from 'lucide-react-native'
import { movableReserves } from '@capi/shared/reserves'
import { useState } from 'react'
import { View } from 'react-native'
import type { ReservesDto } from '#/api/types.gen'
import { Offers } from '#/envelopes/Offers'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Cushion } from '#/reserves/Cushion'
import { Head } from '#/reserves/Head'
import { ArrangeKey } from '#/ui/ArrangeKey'
import { Lanes } from '#/reserves/Lanes'
import { reservesQuery } from '#/reserves/queries'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { radii } from '#/lib/tokens'

/** A panel of the page: the month's amount, a reserve's part, the cushion. */
function openPanel(pathname: '/chaque-mois' | '/matelas', reserve?: string) {
  haptic.open()
  router.push({ pathname, params: reserve ? { reserve } : {} })
}

const create = () => {
  haptic.open()
  router.push('/nouvelle-enveloppe')
}

/**
 * Réserves (#996, #1075, « L · La course », #1095): the savings plan. What
 * all the reserves hold as the big figure with « chaque mois » beside it,
 * a card per reserve in the order the plan fills them, then the cushion.
 */
function Reserves() {
  const theme = useTheme()
  const plan = useQuery(reservesQuery)
  const [dragging, setDragging] = useState(false)
  const header = (
    <PageHeader
      title="Réserves"
      icon={PiggyBank}
      back={{ label: 'Menu', href: '/menu' }}
    />
  )
  if (plan.isError && !plan.data)
    return (
      <LoadError
        error={plan.error}
        busy={plan.isFetching}
        onRetry={() => void plan.refetch()}
      />
    )
  if (!plan.data)
    return (
      <Screen>
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  if (plan.data.reserves.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState
          icon={PiggyBank}
          color={theme.chart1}
          title="Ton argent mis de côté, but par but"
          note="Rien ne bouge sur tes comptes"
        >
          <Button
            icon={Shield}
            label="Créer mon matelas"
            onPress={() => openPanel('/matelas')}
          />
          <Button kind="quiet" label="Autre réserve" onPress={create} />
        </EmptyState>
      </Screen>
    )
  return (
    <Screen still={dragging}>
      {header}
      <Found plan={plan.data} onDragging={setDragging} />
    </Screen>
  )
}

function Found({
  plan,
  onDragging,
}: {
  plan: ReservesDto
  onDragging: (dragging: boolean) => void
}) {
  const [arranging, setArranging] = useState(false)
  const arrange = (on: boolean) => {
    haptic.open()
    setArranging(on)
  }
  return (
    <>
      <Head plan={plan} onMonthly={() => openPanel('/chaque-mois')} />
      <Offers />
      <View style={{ gap: 11 }}>
        <SectionTitle
          end={
            movableReserves(plan.reserves).length > 1 && (
              <ArrangeKey on={arranging} onPress={() => arrange(!arranging)} />
            )
          }
        >
          Réserves
        </SectionTitle>
        <Lanes
          plan={plan}
          arranging={arranging}
          onArrange={() => arrange(true)}
          onOpen={(reserve) => openPanel('/chaque-mois', reserve.envelopeId)}
          onDragging={onDragging}
        />
        <Button
          kind="quiet"
          icon={Plus}
          label="Nouvelle réserve"
          onPress={create}
        />
      </View>
      <Cushion
        plan={plan}
        onChoose={() => openPanel('/matelas')}
        onOpen={(envelopeId) => {
          haptic.open()
          router.push(`/envelopes/${envelopeId}`)
        }}
      />
      {plan.cushionEnvelopeId !== null && (
        <PageEnd>
          <Button
            kind="card"
            icon={Shield}
            label="Changer de matelas"
            onPress={() => openPanel('/matelas')}
          />
        </PageEnd>
      )}
    </>
  )
}

export default function ReservesRoute() {
  return (
    <Gated path="/reserves">
      <Reserves />
    </Gated>
  )
}
