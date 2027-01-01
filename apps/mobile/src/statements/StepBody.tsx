import { pdfTitle } from '@capi/shared/import-preview'
import { useQuery } from '@tanstack/react-query'
import { router, useNavigation } from 'expo-router'
import { useState } from 'react'
import { RotateCw } from 'lucide-react-native'
import type { AccountDto } from '#/api/types.gen'
import { AskRow } from '#/assistants/AskRow'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { openNewPayslip } from '#/salary/open'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { AccountPills } from './AccountPills'
import { askFormat } from './ask-format'
import { KeepPdf } from './KeepPdf'
import { lookAgain, removeStep, stepAccount, stepDone, stepRead } from './queue'
import { importsQuery } from './queries'
import type { Step } from './queue'
import { useReadStep } from './read-step'
import type { StatementItem } from './read-step'
import { StepPoster } from './StepPoster'

export const openPreview = (importId: string) => {
  haptic.open()
  router.push(`/import/${importId}`)
}

/** A step that is no statement to read, or is done: what its document is. */
export function OtherStep({
  step,
  line,
  accounts,
}: {
  step: Step
  line: string
  accounts: AccountDto[]
}) {
  return (
    <>
      <StepPoster step={step} line={line} />
      {!step.done && <OtherKeys step={step} accounts={accounts} />}
    </>
  )
}

function OtherKeys({ step, accounts }: { step: Step; accounts: AccountDto[] }) {
  const { key, item } = step
  const salary = !moduleOff('/salary', useModules())
  if (item.kind === 'error')
    return item.again ? (
      <LookAgain step={step} accounts={accounts} />
    ) : (
      <Remove step={step} />
    )
  if (item.kind !== 'payslip' && item.kind !== 'unknown') return null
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
      {!(item.kind === 'unknown' && item.kept) && (
        <KeepPdf
          kind="card"
          file={item.file}
          fields={{
            kind: 'other',
            title: pdfTitle(item.file.name, 'Document'),
          }}
          onKept={() => stepDone(key, 'Dans le coffre')}
        />
      )}
    </>
  )
}

/** Capi refuses the file: nothing else to do with it. */
function Remove({ step }: { step: Step }) {
  return (
    <Button
      kind="card"
      label="Retirer"
      onPress={() => {
        haptic.key()
        removeStep(step.key)
      }}
    />
  )
}

/** What failed may pass now (#1888). */
function Again({ busy, onAgain }: { busy: boolean; onAgain: () => void }) {
  return (
    <Button
      icon={RotateCw}
      label="Réessayer"
      busy={busy}
      onPress={() => {
        haptic.key()
        onAgain()
      }}
    />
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
  return <Again busy={busy} onAgain={() => void again()} />
}

interface StatementProps {
  step: Step
  item: StatementItem
  line: string
  accounts: AccountDto[]
  /** Its preview opens as soon as it is read. */
  alone: boolean
}

/**
 * A statement: read as soon as its account is known, else « Quel compte ? »
 * with the accounts of its kind; then « Vérifier » opens its preview.
 */
export function StatementStep({ alone, line, ...props }: StatementProps) {
  const { step, item } = props
  const navigation = useNavigation()
  const reading = useReadStep(step, item, (read) => {
    // Relevés stays drawn under « La suite »: out of sight, it opens nothing.
    if (alone && navigation.isFocused()) openPreview(read)
  })
  const { failure, unknown } = reading
  return (
    <>
      <StepPoster
        step={step}
        line={unknown ? 'Format inconnu' : line}
        trouble={failure}
      />
      <StatementKeys {...props} {...reading} />
    </>
  )
}

function StatementKeys({
  step,
  item,
  accounts,
  failure,
  unknown,
}: Omit<StatementProps, 'alone' | 'line'> & ReturnType<typeof useReadStep>) {
  const { importId } = step
  const { accountId } = item
  if (importId)
    return <Button label="Vérifier" onPress={() => openPreview(importId)} />
  if (failure)
    return failure.again ? (
      <Again busy={failure.busy} onAgain={failure.again} />
    ) : (
      <Remove step={step} />
    )
  if (!accountId) {
    const ofKind = accounts.filter(
      ({ type }) => !item.accountKind || type === item.accountKind,
    )
    return (
      <Card style={{ padding: 16 }}>
        <AccountPills
          accounts={ofKind.length > 0 ? ofKind : accounts}
          value={null}
          onChange={(id) => stepAccount(step.key, id)}
        />
      </Card>
    )
  }
  if (!unknown) return <Button busy label="Lecture" onPress={() => undefined} />
  return (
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
  )
}
