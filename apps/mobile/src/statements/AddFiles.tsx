import { currentStep, doneWords } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileUp, ListChecks } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { askGuide } from '#/bank-guide/ask-guide'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { TextLink } from '#/ui/TextLink'
import { toastFailed } from '#/ui/Toast'
import { NEXT } from './open-steps'
import { importsQuery } from './queries'
import { severalSteps, startQueue, useReading, useSteps } from './queue'
import { StepList } from './StepList'

const openNext = () => {
  haptic.open()
  router.push(NEXT)
}

/**
 * « Ajouter un relevé », alone (the owner's « Une ligne par compte »,
 * 2026-12-26: no account to pick first). Several files go to « La suite »
 * (#1648), a step each, which a row here comes back to; one alone is read
 * in place: its preview, or « Quel compte ? » when the file does not say it,
 * or why Capi cannot read it. On an account's page a bank export goes to
 * that account.
 */
export function AddFiles({
  accounts,
  accountId,
}: {
  /** The accounts that take an import. */
  accounts: AccountDto[]
  /** The account of the page the files are added from. */
  accountId?: string
}) {
  const theme = useTheme()
  const list = useSteps()
  const waits = list !== null && currentStep(list) !== undefined
  if (waits && !severalSteps(list))
    return <StepList list={list} accounts={accounts} alone />
  return (
    <View style={{ gap: 12 }}>
      {waits && (
        <Row
          card
          leading={<Disc icon={ListChecks} color={theme.primary} size={44} />}
          title="La suite"
          subtitle={doneWords(list)}
          onPress={openNext}
        />
      )}
      <Start accounts={accounts} accountId={accountId} />
    </View>
  )
}

function Start({
  accounts,
  accountId,
}: {
  accounts: AccountDto[]
  accountId?: string
}) {
  const history = useQuery(importsQuery)
  const assistant = useModules()('assistant')
  const [picking, setPicking] = useState(false)
  const reading = useReading()
  const add = async () => {
    haptic.key()
    setPicking(true)
    try {
      const files = await pickFiles('statements')
      if (files.length === 0) return
      const several = await startQueue(files, {
        accounts,
        imports: history.data ?? [],
        picked: accountId ?? null,
        assistant,
      })
      if (several) openNext()
    } catch {
      haptic.refused()
      toastFailed('Pas ajouté, réessaie')
    } finally {
      setPicking(false)
    }
  }
  // The account the file goes to, when there is no doubt: its bank's guide.
  const account =
    accounts.find(({ id }) => id === accountId) ??
    (accounts.length === 1 ? accounts[0] : undefined)
  return (
    <View style={{ gap: 4 }}>
      <Button
        icon={FileUp}
        label="Ajouter un relevé"
        busy={picking || reading}
        onPress={() => void add()}
      />
      <TextLink
        label="Où trouver mon fichier ?"
        disabled={picking || reading}
        onPress={() =>
          askGuide({
            bankName: account?.institution,
            onDrop: () => void add(),
          })
        }
      />
    </View>
  )
}
