import { filingReady } from '@capi/shared/document-filing'
import type { FilingChoice } from '@capi/shared/document-filing'
import { documentErrorMessage } from '@capi/shared/documents'
import { router } from 'expo-router'
import { CircleCheck, FolderInput, X } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { ScrollView } from 'react-native'
import { DocumentPreview } from '#/filing/DocumentPreview'
import { fileAll } from '#/filing/finish'
import { PlaceRows } from '#/filing/PlaceRows'
import { PlaceTiles } from '#/filing/PlaceTiles'
import {
  endProgress,
  moveProgress,
  sayOf,
  useProgress,
} from '#/filing/progress'
import { dropGathered } from '#/filing/shared-files'
import { useFiling } from '#/filing/use-filing'
import type { Filed } from '#/filing/use-filing'
import { haptic } from '#/lib/haptics'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { NEXT } from '#/statements/open-steps'
import { RunSteps } from '#/statements/RunSteps'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { toast, toastFailed } from '#/ui/Toast'

/**
 * Where « Terminer » leads: « La suite » when something is left to do, on
 * Relevés for one statement alone; else « À faire ».
 */
function leaveTo({ read, kept, several }: Awaited<ReturnType<typeof fileAll>>) {
  if (read > 0) {
    router.dismissTo('/import')
    if (several) router.push(NEXT)
    return
  }
  if (kept > 0)
    toast({ text: kept > 1 ? `${kept} documents rangés` : 'Document rangé' })
  router.dismissTo('/todo')
}

/**
 * « Ranger » (#1640; the owner, 2026-12-29: « les documents un par un, c'est
 * pas mal, mais il faudrait un aperçu »): each document brought into Capi,
 * as it is, then where it goes. What Capi recognised is chosen already.
 * Nothing is sent before « Terminer »; left halfway, « À faire » comes back
 * to the same document.
 */
export default function Filing() {
  const { documents, accounts, payslips, assistant } = useFiling()
  const { at: wanted } = useProgress()
  const at = Math.min(wanted, Math.max(documents.length - 1, 0))
  const filed = documents.at(at)
  const [busy, setBusy] = useState(false)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false })
  }, [filed?.key])

  const finish = async () => {
    // One said ready before may ask again: its account was archived since.
    const lacking = documents.findIndex((each) => !isReady(each))
    if (lacking >= 0) return moveProgress({ at: lacking })
    setBusy(true)
    const sent = await fileAll(documents.filter(isSeen), {
      payslips,
      assistant,
    })
    setBusy(false)
    const { failed } = sent
    if (failed) {
      haptic.refused()
      moveProgress({ at: failed.at })
      return toastFailed(documentErrorMessage(refusal(failed.error)))
    }
    haptic.done()
    endFiling(documents)
    leaveTo(sent)
  }
  const next = () => {
    if (!filed) return
    haptic.key()
    sayOf(filed.key, filed.choice)
    if (at === documents.length - 1) void finish()
    else moveProgress({ at: at + 1 })
  }

  return (
    <Screen fill scroll={scroll}>
      <PageHeader title="Ranger" icon={FolderInput} />
      {filed ? (
        <>
          <View style={{ gap: 14 }}>
            <RunSteps at={at + 1} total={documents.length} />
            <DocumentPreview
              key={filed.key}
              filed={filed}
              onOpen={() => {
                haptic.open()
                router.push({
                  pathname: '/filing/page',
                  params: { key: filed.key },
                })
              }}
            />
            <Said
              key={`said-${filed.key}`}
              filed={filed}
              accounts={accounts}
              payslips={payslips}
            />
          </View>
          <Keys
            first={at === 0}
            last={at === documents.length - 1}
            blocked={filed.document?.kind === 'blocked'}
            ready={isReady(filed)}
            busy={busy}
            onBack={() => {
              haptic.key()
              moveProgress({ at: at - 1 })
            }}
            onNext={next}
          />
        </>
      ) : (
        <Empty />
      )}
    </Screen>
  )
}

const isSeen = (
  filed: Filed,
): filed is Filed & { document: NonNullable<Filed['document']> } =>
  filed.document !== null

const isReady = (filed: Filed) =>
  isSeen(filed) && filingReady(filed.document, filed.choice)

/** What could not be filed waits from the start; else nothing is kept. */
function endFiling(documents: readonly Filed[]) {
  const left = documents.some(({ document }) => document?.kind === 'blocked')
  if (left) moveProgress({ at: 0 })
  else endProgress()
}

/** The tiles, then what goes with the one chosen. */
function Said({
  filed,
  accounts,
  payslips,
}: {
  filed: Filed
  accounts: ReturnType<typeof useFiling>['accounts']
  payslips: boolean
}) {
  const theme = useTheme()
  const { key, file, document, choice, places } = filed
  const say = (change: Partial<FilingChoice>) =>
    sayOf(key, { ...choice, ...change })
  if (!document && filed.failed)
    return (
      <Button
        kind="quiet"
        label="Pas de réponse, réessayer"
        onPress={() => {
          haptic.key()
          filed.retry()
        }}
      />
    )
  if (!document)
    return <ActivityIndicator color={theme.primary} style={{ padding: 24 }} />
  if (document.kind === 'blocked')
    return (
      <Row
        card
        leading={<Disc icon={X} color={theme.primary} size={44} />}
        title="Retirer ce document"
        onPress={() => {
          haptic.key()
          dropGathered(file)
        }}
      />
    )
  return (
    <>
      {places.length > 1 && (
        <>
          {choice.place === null && <SectionTitle>C’est quoi ?</SectionTitle>}
          <PlaceTiles
            places={places}
            value={choice.place}
            onChange={(place) => say({ place })}
          />
        </>
      )}
      <PlaceRows
        filed={filed}
        accounts={accounts}
        payslips={payslips}
        onSay={say}
      />
    </>
  )
}

/** « Précédent » beside « Suivant », at the foot of the page. */
function Keys({
  first,
  last,
  blocked,
  ready,
  busy,
  onBack,
  onNext,
}: {
  first: boolean
  last: boolean
  blocked: boolean
  ready: boolean
  busy: boolean
  onBack: () => void
  onNext: () => void
}) {
  let label = last ? 'Terminer' : 'Suivant'
  if (blocked && !last) label = 'Passer'
  return (
    <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 10 }}>
      {!first && (
        <View style={{ flex: 1 }}>
          <Button
            kind="quiet"
            label="Précédent"
            disabled={busy}
            onPress={onBack}
          />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Button label={label} busy={busy} disabled={!ready} onPress={onNext} />
      </View>
    </View>
  )
}

function Empty() {
  const theme = useTheme()
  return (
    <EmptyState icon={CircleCheck} title="Tout est rangé" color={theme.good}>
      <Button
        kind="quiet"
        label="Voir ce qu’il reste à faire"
        onPress={() => {
          haptic.key()
          router.dismissTo('/todo')
        }}
      />
    </EmptyState>
  )
}
