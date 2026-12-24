import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { useState } from 'react'
import { formatWholeEuros } from '@capi/shared/money'
import { CUSHION, CUSHION_MONTHS, cushionTarget } from '@capi/shared/reserves'
import type { ReservesDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { categoryIcon } from '#/lib/icons'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { createEnvelope, reservesQuery, setCushion } from '#/reserves/queries'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const NEW = 'new'

/**
 * « Matelas » (#996), a half panel: which reserve is the safety cushion,
 * filled first, or a new one of three months of expenses.
 */
export default function CushionPanel() {
  const plan = useQuery(reservesQuery)
  return (
    <Sheet>
      {plan.data ? (
        <Choice plan={plan.data} />
      ) : (
        plan.isError && (
          <LoadError
            error={plan.error}
            busy={plan.isFetching}
            onRetry={() => void plan.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

function Choice({ plan }: { plan: ReservesDto }) {
  const theme = useTheme()
  const target = cushionTarget(plan.averageExpenseCents)
  const [choice, setChoice] = useState(plan.cushionEnvelopeId ?? NEW)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function save() {
    setBusy(true)
    setError(undefined)
    try {
      let created: string | null = null
      if (choice === NEW) {
        const envelope = await createEnvelope({
          ...CUSHION,
          ...(target !== null ? { targetCents: target } : {}),
        })
        created = envelope.id
      }
      await setCushion(created ?? choice)
      haptic.done()
      toast({ text: 'Matelas enregistré' })
      router.back()
      if (created) router.push(`/envelopes/${created}`)
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  return (
    <>
      <PanelPage title="Matelas" foot={90}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -8 }}>
          La réserve remplie en premier
        </T>
        <Card style={{ padding: 6 }}>
          <ChoiceRows
            value={choice}
            onChange={setChoice}
            options={[
              {
                value: NEW,
                label: `Nouveau · ${CUSHION_MONTHS} mois`,
                icon: Plus,
                note: target === null ? undefined : formatWholeEuros(target),
              },
              ...plan.reserves.map((reserve) => ({
                value: reserve.envelopeId,
                label: reserve.name,
                icon: categoryIcon(reserve.icon ?? 'piggy-bank'),
                color: reserve.color ?? undefined,
                cents: reserve.totalCents,
              })),
            ]}
          />
        </Card>
      </PanelPage>
      <SaveDock
        busy={busy}
        onSave={() => void save()}
        above={
          error && (
            <T
              size={16.5}
              color={theme.destructive}
              accessibilityLiveRegion="polite"
              style={{ textAlign: 'center' }}
            >
              {error}
            </T>
          )
        }
      />
    </>
  )
}
