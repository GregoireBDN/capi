import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Users } from 'lucide-react-native'
import { useState } from 'react'
import { openSharedBudget } from '#/budget/open'
import { PanelPage } from '#/budget/PanelPage'
import { startSharedBudget } from '#/budget/shared-queries'
import { haptic } from '#/lib/haptics'
import { sharedBudgetsQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceRows } from '#/ui/Choices'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { toastFailed } from '#/ui/Toast'

/**
 * « Budget commun »: starts a shared budget (#562) with a contact linked to
 * a Capi user (#561). The other one joins it from their own Budget page.
 */
export default function StartSharedPanel() {
  const theme = useTheme()
  const shared = useQuery(sharedBudgetsQuery)
  const [busy, setBusy] = useState<string | null>(null)
  const start = (contactId: string) => {
    if (busy) return
    setBusy(contactId)
    startSharedBudget(contactId)
      .then((created) => {
        haptic.done()
        router.back()
        openSharedBudget(created.id)
      })
      .catch((why: unknown) => {
        haptic.refused()
        toastFailed(saveFailure(why))
        setBusy(null)
      })
  }
  const candidates = shared.data?.candidates
  return (
    <Sheet>
      {shared.isError && !candidates && (
        <LoadError
          error={shared.error}
          busy={shared.isFetching}
          onRetry={() => void shared.refetch()}
        />
      )}
      {candidates && (
        <PanelPage title="Budget commun avec…">
          {candidates.length === 0 ? (
            <EmptyState icon={Users} title="Personne à qui le proposer" />
          ) : (
            <Card style={{ padding: 7 }}>
              <ChoiceRows
                value={busy}
                onChange={start}
                options={candidates.map((candidate) => ({
                  value: candidate.contactId,
                  label: candidate.name,
                  icon: Users,
                  color: theme.chart7,
                }))}
              />
            </Card>
          )}
        </PanelPage>
      )}
    </Sheet>
  )
}
