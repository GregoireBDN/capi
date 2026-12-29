import { shownStep, stepAfter } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { ListChecks } from 'lucide-react-native'
import { useEffect, useRef } from 'react'
import type { ComponentRef } from 'react'
import { View } from 'react-native'
import type { ScrollView } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import type { PickedFile } from '#/lib/pick-files'
import { accountsQuery } from '#/lib/queries'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { leaveStatements } from '#/statements/open-steps'
import { takesImports } from '#/statements/queries'
import { chooseStep, endSteps, useSteps } from '#/statements/queue'
import { RunSteps } from '#/statements/RunSteps'
import { StepCard } from '#/statements/StepCard'
import { StepList } from '#/statements/StepList'
import { Button } from '#/ui/Button'

/**
 * « La suite » (#1648; the owner, 2026-12-29: « un stepper qui me dit les
 * choses à faire », then « suivant précédent, étape par étape, pas une page
 * entière »): what each document added or filed together still needs, one at a
 * time. Left halfway, « À faire » and Relevés come back to it; what became of
 * each and « Terminé » at the end.
 */
export default function NextStepsPage() {
  const list = useSteps()
  const accounts = useQuery(accountsQuery).data ?? []
  const none = list === null
  useEffect(() => {
    if (none) leaveStatements(false, true)
  }, [none])
  const shown = list && shownStep(list)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false })
  }, [shown?.key])
  if (!list) return null
  const own = accounts.filter(takesImports)
  return (
    <Screen fill scroll={scroll}>
      <PageHeader
        title="La suite"
        icon={ListChecks}
        back={{ label: 'Relevés', href: '/import' }}
      />
      {shown ? (
        <>
          <View style={{ gap: 14 }}>
            <RunSteps
              at={list.steps.indexOf(shown) + 1}
              total={list.steps.length}
            />
            <StepCard list={list} accounts={own} />
          </View>
          <Keys list={list} />
        </>
      ) : (
        <End list={list} accounts={own} />
      )}
    </Screen>
  )
}

/** « Précédent » beside « Suivant », at the foot of the page. */
function Keys({ list }: { list: NextSteps<PickedFile> }) {
  const step = shownStep(list)
  if (!step) return null
  const at = list.steps.indexOf(step)
  const before = at > 0 ? list.steps[at - 1] : undefined
  const after = stepAfter(list, step.key)
  const show = (key: number | null) => {
    haptic.key()
    chooseStep(key)
  }
  return (
    <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 10 }}>
      {before && (
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            label="Précédent"
            onPress={() => show(before.key)}
          />
        </View>
      )}
      {/* The last one left has nothing after it but its own key. */}
      {(after ?? step.done) && (
        <View style={{ flex: 1 }}>
          <Button
            // Its own key is the blue one, until it is done.
            kind={step.done ? 'solid' : 'quiet'}
            label="Suivant"
            onPress={() => show(after?.key ?? null)}
          />
        </View>
      )}
    </View>
  )
}

/** Nothing left: what became of each document. */
function End({
  list,
  accounts,
}: {
  list: NextSteps<PickedFile>
  accounts: AccountDto[]
}) {
  return (
    <>
      <StepList list={list} accounts={accounts} />
      <View style={{ marginTop: 'auto' }}>
        <Button
          label="Terminé"
          onPress={() => {
            haptic.done()
            endSteps()
          }}
        />
      </View>
    </>
  )
}
