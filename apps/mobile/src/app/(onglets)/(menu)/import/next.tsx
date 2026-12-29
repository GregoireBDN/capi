import { currentStep } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { ListChecks } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { accountsQuery } from '#/lib/queries'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { leaveStatements } from '#/statements/open-steps'
import { takesImports } from '#/statements/queries'
import { endSteps, useSteps } from '#/statements/queue'
import { StepList } from '#/statements/StepList'
import { Button } from '#/ui/Button'

/**
 * « La suite » (#1648; the owner, 2026-12-29: « un stepper qui me dit les
 * choses à faire »): what each document added or filed together still needs,
 * one step each. Left halfway, « À faire » and Relevés come back to it; « Terminé »
 * once every step is ticked.
 */
export default function NextStepsPage() {
  const list = useSteps()
  const accounts = useQuery(accountsQuery).data ?? []
  const none = list === null
  useEffect(() => {
    if (none) leaveStatements(false, true)
  }, [none])
  if (!list) return null
  return (
    <Screen fill>
      <PageHeader
        title="La suite"
        icon={ListChecks}
        back={{ label: 'Relevés', href: '/import' }}
      />
      <StepList list={list} accounts={accounts.filter(takesImports)} />
      {!currentStep(list) && (
        <View style={{ marginTop: 'auto' }}>
          <Button
            label="Terminé"
            onPress={() => {
              haptic.done()
              endSteps()
            }}
          />
        </View>
      )}
    </Screen>
  )
}
