import { currentStep, doneWords } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileUp, ListChecks } from 'lucide-react-native'
import { useState } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { askGuide } from '#/bank-guide/ask-guide'
import { haptic } from '#/lib/haptics'
import { pickFiles } from '#/lib/pick-files'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Docked } from '#/nav/head-slot'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { TextLink } from '#/ui/TextLink'
import { toastFailed } from '#/ui/Toast'
import { NEXT } from './open-steps'
import { importsQuery } from './queries'
import { severalSteps, startQueue, useReading, useSteps } from './queue'

const openNext = () => {
  haptic.open()
  router.push(NEXT)
}

/** The file added alone, while it waits: read in place, over the page. */
export function useFileAlone() {
  const list = useSteps()
  const waits = list !== null && currentStep(list) !== undefined
  return waits && !severalSteps(list) ? list : null
}

/** Files added together, not done with yet: back to « La suite » (#1648). */
export function NextStepsRow() {
  const theme = useTheme()
  const list = useSteps()
  if (!severalSteps(list) || !list || currentStep(list) === undefined)
    return null
  return (
    <Row
      card
      leading={<Disc icon={ListChecks} color={theme.primary} size={44} />}
      title="La suite"
      subtitle={doneWords(list)}
      onPress={openNext}
    />
  )
}

/**
 * Picks the files and sends each where it is read. Several go to « La
 * suite » (#1648), a step each; one alone is read in place: its preview, or
 * « Quel compte ? » when the file does not say it, or why Capi cannot read
 * it. `accountId`: the account whose page or card they are added from.
 */
export function useAddFiles(accounts: AccountDto[], accountId?: string) {
  const history = useQuery(importsQuery)
  const assistant = useModules()('assistant')
  const [picking, setPicking] = useState(false)
  const reading = useReading()
  const add = async (to = accountId) => {
    haptic.key()
    setPicking(true)
    try {
      const files = await pickFiles('statements')
      if (files.length === 0) return
      const several = await startQueue(files, {
        accounts,
        imports: history.data ?? [],
        picked: to ?? null,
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
  return { add, busy: picking || reading }
}

/**
 * « Ajouter un relevé », above the tab bar while the page scrolls (#1650),
 * and in the page the way to find the file at the bank.
 */
export function AddFiles({
  accounts,
  accountId,
  files: { add, busy },
}: {
  /** The accounts that take an import. */
  accounts: AccountDto[]
  /** The account of the page the files are added from. */
  accountId?: string
  files: ReturnType<typeof useAddFiles>
}) {
  // The account the file goes to, when there is no doubt: its bank's guide.
  const account =
    accounts.find(({ id }) => id === accountId) ??
    (accounts.length === 1 ? accounts[0] : undefined)
  return (
    <>
      <TextLink
        label="Où trouver mon fichier ?"
        disabled={busy}
        onPress={() =>
          askGuide({
            bankName: account?.institution,
            onDrop: () => void add(),
          })
        }
      />
      <Docked>
        <Button
          icon={FileUp}
          label="Ajouter un relevé"
          busy={busy}
          onPress={() => void add()}
        />
      </Docked>
    </>
  )
}
