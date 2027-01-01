import { pdfTitle } from '@capi/shared/import-preview'
import { isPdfFile } from '@capi/shared/import-queue'
import { accountLabel } from '@capi/shared/statements'
import { Button, Spinner } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderLockIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  importProfilesControllerInspect,
  importsControllerPreview,
} from '#/api'
import type { AccountDto, CsvInspectionDto, ImportDetailDto } from '#/api'
import { AskButton } from '#/components/access'
import { documentErrorMessage, fileDocument } from '#/components/documents'
import { PayslipEditor } from '#/components/payslips'
import { ModuleGate, useModuleOn } from '#/lib/modules'
import { toast } from '#/lib/toast'
import { importQuery, unwrap } from './api'
import { ClaudeSteps } from './ClaudeSteps'
import {
  isUnrecognisedFormat,
  mayReadAgain,
  uploadErrorMessage,
} from './errors'
import { removeStep, stepAccount, stepDone, stepRead } from './import-run'
import type { Step } from './import-run'
import { useOpenPreview } from './open-reads'
import { ProfileMappingForm } from './ProfileMappingForm'

type ItemOf<TKind extends Step['item']['kind']> = Extract<
  Step['item'],
  { kind: TKind }
>

interface StepBodyProps {
  step: Step
  accounts: readonly AccountDto[]
  /** One file on Relevés: what it leads to opens at once. */
  alone: boolean
}

/** What the step open asks for, by what the document is (#1648). */
export function StepBody({ step, accounts, alone }: StepBodyProps) {
  const { item } = step
  const salary = useModuleOn('salary')
  switch (item.kind) {
    case 'kept':
      return null
    case 'statement':
      return (
        <Statement step={step} item={item} accounts={accounts} alone={alone} />
      )
    case 'payslip':
      // Without the salary module (#982), a payslip is a PDF like any.
      return salary ? (
        <Payslip step={step} item={item} alone={alone} />
      ) : (
        <Keys step={step} file={item.file} />
      )
    case 'unknown':
      return (
        <Keys step={step} file={item.kept ? undefined : item.file}>
          {/* The connected assistant with the question typed (#1059), else
              the three steps. */}
          <ModuleGate id="assistant">
            <AskButton
              phrase="import-pdf"
              className="rounded-full"
              fallback={<ClaudeSteps />}
            />
          </ModuleGate>
        </Keys>
      )
    case 'error':
      return <Keys step={step} />
  }
}

/** « Garder le PDF » and « Retirer », after what the step offers first. */
function Keys({
  step,
  file,
  children,
}: {
  step: Step
  /** What the vault may keep. */
  file?: File
  children?: React.ReactNode
}) {
  // The vault, with the documents module (#982).
  const vault = useModuleOn('documents')
  const keep = useMutation({
    mutationFn: (kept: File) =>
      fileDocument({
        kind: 'other',
        title: pdfTitle(kept.name, 'Document'),
        file: kept,
      }),
    onSuccess: () => stepDone(step.key, 'Dans le coffre'),
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  return (
    <div className="flex flex-wrap gap-2 *:flex-auto">
      {children && <div className="grid basis-full">{children}</div>}
      {file && isPdfFile(file) && vault && (
        <Button
          variant="secondary"
          loading={keep.isPending}
          onClick={() => keep.mutate(file)}
        >
          <FolderLockIcon aria-hidden />
          Garder le PDF
        </Button>
      )}
      <Remove step={step} />
    </div>
  )
}

function Remove({ step }: { step: Step }) {
  return (
    <Button variant="secondary" onClick={() => removeStep(step.key)}>
      Retirer
    </Button>
  )
}

function Payslip({
  step,
  item,
  alone,
}: {
  step: Step
  item: ItemOf<'payslip'>
  alone: boolean
}) {
  const [open, setOpen] = useState(alone)
  return (
    <>
      <Keys step={step} file={item.file}>
        <Button onClick={() => setOpen(true)}>Lire la fiche</Button>
      </Keys>
      <PayslipEditor
        open={open}
        pdf={item.file}
        onOpenChange={setOpen}
        onAdded={() => stepDone(step.key)}
      />
    </>
  )
}

type Reading =
  | { detail: ImportDetailDto }
  /** No reader knows it: its columns are asked, once for this bank. */
  | { unknown: CsvInspectionDto }

async function readStatement(
  { file, statement }: ItemOf<'statement'>,
  accountId: string,
): Promise<Reading> {
  const body = {
    file,
    accountId,
    ...(statement !== undefined && { statement }),
  }
  try {
    const detail = await unwrap(
      importsControllerPreview({ body, throwOnError: false }),
    )
    return { detail }
  } catch (error) {
    if (!isUnrecognisedFormat(error)) throw error
    return {
      unknown: await unwrap(
        importProfilesControllerInspect({
          body: { file },
          throwOnError: false,
        }),
      ),
    }
  }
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
}: StepBodyProps & { item: ItemOf<'statement'> }) {
  const { key, importId } = step
  const { accountId, file, statement } = item
  const assistant = useModuleOn('assistant')
  const openPreview = useOpenPreview()
  const queryClient = useQueryClient()
  // Once only, even if the page is left and drawn again meanwhile.
  const { data, error, fetchStatus, refetch } = useQuery({
    queryKey: ['import-steps', fileKey(file), statement ?? null, accountId],
    queryFn: () => readStatement(item, accountId!),
    enabled: accountId !== null && importId === null,
    retry: false,
    staleTime: Infinity,
  })
  const detail = data && 'detail' in data ? data.detail : null
  useEffect(() => {
    if (!detail || importId !== null) return
    stepRead(key, detail)
    queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
    if (alone) openPreview(detail, file)
    // Once read; what it leads to may be another function meanwhile.
  }, [detail])

  if (importId) {
    return (
      <Button fullWidth onClick={() => openPreview(importId, file)}>
        Vérifier
      </Button>
    )
  }
  if (error) {
    return (
      <>
        <p role="alert" className="text-destructive text-sm">
          {uploadErrorMessage(error, assistant)}
        </p>
        <div className="flex flex-wrap gap-2 *:flex-auto">
          {/* The network's doing, not the file's: read again (#1888). */}
          {mayReadAgain(error) && (
            <Button
              loading={fetchStatus !== 'idle'}
              onClick={() => void refetch()}
            >
              Réessayer
            </Button>
          )}
          <Remove step={step} />
        </div>
      </>
    )
  }
  if (!accountId) {
    const choices = accounts.filter(
      (a) => !item.accountKind || a.type === item.accountKind,
    )
    return (
      <>
        <div role="group" aria-label="Comptes" className="flex flex-wrap gap-2">
          {(choices.length > 0 ? choices : accounts).map((a, _, shown) => (
            <Button
              key={a.id}
              variant="secondary"
              className="rounded-full"
              onClick={() => stepAccount(key, a.id)}
            >
              {accountLabel(a, shown)}
            </Button>
          ))}
        </div>
        <Keys step={step} />
      </>
    )
  }
  if (data && 'unknown' in data) {
    return (
      <ProfileMappingForm
        file={file}
        accountId={accountId}
        inspection={data.unknown}
        defaultName={
          accounts.find(({ id }) => id === accountId)?.institution ?? ''
        }
        onPreview={(read) => {
          stepRead(key, read)
          openPreview(read, file)
        }}
        onCancel={() => removeStep(key)}
      />
    )
  }
  return (
    <span role="status" className="flex h-11 items-center justify-center">
      <Spinner className="size-6" />
      <span className="sr-only">Lecture du fichier</span>
    </span>
  )
}

const keys = new WeakMap<File, number>()
let files = 0
/** What tells two files dropped apart, whatever their names. */
function fileKey(file: File): number {
  const key = keys.get(file) ?? (files += 1)
  keys.set(file, key)
  return key
}
