import { pdfTitle } from '@capi/shared/import-preview'
import { useQuery } from '@tanstack/react-query'
import { router, useNavigation } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { AskRow } from '#/assistants/AskRow'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { openNewPayslip } from '#/salary/open'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { AccountPills } from './AccountPills'
import { askFormat } from './ask-format'
import { KeepPdf } from './KeepPdf'
import { lookAgain, removeStep, stepAccount, stepDone, stepRead } from './queue'
import { importsQuery } from './queries'
import type { Step } from './queue'
import { useReadStep } from './read-step'
import type { StatementItem } from './read-step'

export const openPreview = (importId: string) => {
  haptic.open()
  router.push(`/import/${importId}`)
}

/** What the step open asks for, by what the document is. */
export function StepBody({
  step,
  accounts,
  alone,
}: {
  step: Step
  accounts: AccountDto[]
  /** Its preview opens as soon as it is read. */
  alone: boolean
}) {
  const { key, item } = step
  const salary = !moduleOff('/salary', useModules())
  if (item.kind === 'kept') return null
  if (item.kind === 'statement')
    return (
      <Statement step={step} item={item} accounts={accounts} alone={alone} />
    )
  if (item.kind === 'error')
    return item.again ? (
      <LookAgain step={step} accounts={accounts} />
    ) : (
      <Remove step={step} />
    )
  return (
    <>
      {item.kind === 'payslip' && salary && (
        <Button
          label="Lire la fiche"
          onPress={() =>
            openNewPayslip(undefined, {
              file: item.file,
              onAdded: () => stepDone(key),
            })
          }
        />
      )}
      {item.kind === 'unknown' && (
        <AskRow phrase="import-pdf" title="Lire avec l’IA" />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {!(item.kind === 'unknown' && item.kept) && (
          <KeepPdf
            grow
            file={item.file}
            fields={{
              kind: 'other',
              title: pdfTitle(item.file.name, 'Document'),
            }}
            onKept={() => stepDone(key, 'Dans le coffre')}
          />
        )}
        <Remove step={step} />
      </View>
    </>
  )
}

function Remove({ step }: { step: Step }) {
  return (
    <Button
      grow
      kind="quiet"
      label="Retirer"
      onPress={() => {
        haptic.key()
        removeStep(step.key)
      }}
    />
  )
}

/** « Réessayer » beside « Retirer »: what failed may pass now (#1888). */
function Again({
  step,
  busy,
  onAgain,
}: {
  step: Step
  busy: boolean
  onAgain: () => void
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Button
        grow
        label="Réessayer"
        busy={busy}
        onPress={() => {
          haptic.key()
          onAgain()
        }}
      />
      <Remove step={step} />
    </View>
  )
}

/** The API could not be asked what the file is: asked again. */
function LookAgain({ step, accounts }: { step: Step; accounts: AccountDto[] }) {
  const assistant = useModules()('assistant')
  const imports = useQuery(importsQuery).data ?? []
  const [busy, setBusy] = useState(false)
  const again = async () => {
    setBusy(true)
    await lookAgain(step, { accounts, imports, picked: null, assistant })
    setBusy(false)
  }
  return <Again step={step} busy={busy} onAgain={() => void again()} />
}

/**
 * A statement: read as soon as its account is known, else « Quel compte ? »
 * with the accounts of its kind; then « Vérifier » opens its preview.
 */
function Statement({
  step,
  item,
  accounts,
  alone,
}: {
  step: Step
  item: StatementItem
  accounts: AccountDto[]
  alone: boolean
}) {
  const theme = useTheme()
  const { importId } = step
  const navigation = useNavigation()
  const { failure, unknown } = useReadStep(step, item, (read) => {
    // Relevés stays drawn under « La suite »: out of sight, it opens nothing.
    if (alone && navigation.isFocused()) openPreview(read)
  })
  if (importId)
    return <Button label="Vérifier" onPress={() => openPreview(importId)} />
  if (failure)
    return (
      <>
        <T size={16.5} color={theme.destructive}>
          {failure.message}
        </T>
        {failure.again ? (
          <Again step={step} busy={failure.busy} onAgain={failure.again} />
        ) : (
          <Remove step={step} />
        )}
      </>
    )
  const { accountId } = item
  if (!accountId) {
    const ofKind = accounts.filter(
      ({ type }) => !item.accountKind || type === item.accountKind,
    )
    return (
      <>
        <AccountPills
          accounts={ofKind.length > 0 ? ofKind : accounts}
          value={null}
          onChange={(id) => stepAccount(step.key, id)}
        />
        <Remove step={step} />
      </>
    )
  }
  if (!unknown)
    return (
      <ActivityIndicator
        accessibilityLabel="Lecture du fichier"
        color={theme.primary}
        style={{ height: 54 }}
      />
    )
  return (
    <>
      <T size={16.5} color={theme.muted}>
        Format inconnu
      </T>
      <Button
        label="Donner son format"
        onPress={() =>
          askFormat({
            file: item.file,
            accountId,
            inspection: unknown,
            defaultName:
              accounts.find(({ id }) => id === accountId)?.institution ?? '',
            onPreview: (detail) => {
              stepRead(step.key, detail)
              openPreview(detail.id)
            },
          })
        }
      />
      <Remove step={step} />
    </>
  )
}
