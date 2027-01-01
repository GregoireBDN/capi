import { pdfTitle } from '@capi/shared/import-preview'
import { isPdfFile } from '@capi/shared/import-queue'
import { accountLabel } from '@capi/shared/statements'
import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FolderLockIcon, RotateCwIcon } from 'lucide-react'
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
import { StepPoster } from './StepPoster'

type ItemOf<TKind extends Step['item']['kind']> = Extract<
  Step['item'],
  { kind: TKind }
>

/** A quiet key on the page itself: white, not grey on grey. */
const ON_PAGE = 'bg-card! shadow-sm'

/** A step that is no statement to read, or is done: what its document is. */
export function OtherStep({
  step,
  line,
  alone,
}: {
  step: Step
  line: string
  alone: boolean
}) {
  return (
    <>
      <StepPoster step={step} line={line} />
      {!step.done && <OtherKeys step={step} alone={alone} />}
    </>
  )
}

function OtherKeys({ step, alone }: { step: Step; alone: boolean }) {
  const { item } = step
  const salary = useModuleOn('salary')
  switch (item.kind) {
    case 'payslip':
      return (
        <>
          {/* Without the salary module (#982), a payslip is a PDF like any. */}
          {salary && <Payslip step={step} item={item} alone={alone} />}
          <KeepPdf step={step} file={item.file} />
        </>
      )
    case 'unknown':
      return (
        <>
          {/* The connected assistant with the question typed (#1059), else
              the three steps. */}
          <ModuleGate id="assistant">
            <AskButton
              phrase="import-pdf"
              className="rounded-full"
              fallback={<ClaudeSteps />}
            />
          </ModuleGate>
          {!item.kept && <KeepPdf step={step} file={item.file} />}
        </>
      )
    case 'error':
      return <Remove step={step} />
    default:
      return null
  }
}

/** « Garder le PDF »: in the vault, with the documents module (#982). */
function KeepPdf({ step, file }: { step: Step; file: File }) {
  const vault = useModuleOn('documents')
  const keep = useMutation({
    mutationFn: () =>
      fileDocument({
        kind: 'other',
        title: pdfTitle(file.name, 'Document'),
        file,
      }),
    onSuccess: () => stepDone(step.key, 'Dans le coffre'),
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  if (!vault || !isPdfFile(file)) return null
  return (
    <Button
      size="lg"
      variant="secondary"
      className={ON_PAGE}
      loading={keep.isPending}
      onClick={() => keep.mutate()}
    >
      <FolderLockIcon aria-hidden />
      Garder le PDF
    </Button>
  )
}

/** Capi refuses the file: nothing else to do with it. */
function Remove({ step }: { step: Step }) {
  return (
    <Button
      size="lg"
      variant="secondary"
      className={ON_PAGE}
      onClick={() => removeStep(step.key)}
    >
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
      <Button size="lg" onClick={() => setOpen(true)}>
        Lire la fiche
      </Button>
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

interface StatementProps {
  step: Step
  item: ItemOf<'statement'>
  line: string
  accounts: readonly AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone: boolean
}

/** Reads the statement once its account is known; `alone` opens what it gives. */
function useReading({ step, item, alone }: StatementProps) {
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
  return {
    openPreview,
    /** Reads it again. */
    again: () => void refetch(),
    busy: fetchStatus !== 'idle',
    trouble:
      error && importId === null
        ? {
            message: uploadErrorMessage(error, assistant),
            again: mayReadAgain(error),
          }
        : null,
    unknown:
      data && 'unknown' in data && importId === null ? data.unknown : null,
  }
}

/**
 * A statement: read as soon as its account is known, else « Quel compte ? »
 * with the accounts of its kind; then « Vérifier » opens its preview.
 */
export function StatementStep(props: StatementProps) {
  const { step, item, line, accounts } = props
  const reading = useReading(props)
  const { unknown, openPreview } = reading
  const { accountId, file } = item
  // Its columns take the page: no room for the document over them.
  if (unknown && accountId)
    return (
      <div className="card-surface rounded-card p-[18px]">
        <ProfileMappingForm
          file={file}
          accountId={accountId}
          inspection={unknown}
          defaultName={
            accounts.find(({ id }) => id === accountId)?.institution ?? ''
          }
          onPreview={(read) => {
            stepRead(step.key, read)
            openPreview(read, file)
          }}
          onCancel={() => removeStep(step.key)}
        />
      </div>
    )
  return (
    <>
      <StepPoster step={step} line={line} trouble={reading.trouble} />
      <StatementKeys {...props} {...reading} />
    </>
  )
}

function StatementKeys({
  step,
  item: { accountId, accountKind, file },
  accounts,
  trouble,
  busy,
  again,
  openPreview,
}: StatementProps & ReturnType<typeof useReading>) {
  const { key, importId } = step
  if (importId)
    return (
      <Button size="lg" onClick={() => openPreview(importId, file)}>
        Vérifier
      </Button>
    )
  if (trouble)
    // The network's doing, not the file's: read again (#1888).
    return trouble.again ? (
      <Button size="lg" loading={busy} onClick={again}>
        <RotateCwIcon aria-hidden />
        Réessayer
      </Button>
    ) : (
      <Remove step={step} />
    )
  if (accountId)
    return (
      <Button size="lg" loading>
        Lecture du fichier
      </Button>
    )
  const choices = accounts.filter((a) => !accountKind || a.type === accountKind)
  return (
    <div
      role="group"
      aria-label="Comptes"
      className="card-surface rounded-card flex flex-wrap gap-2 p-4"
    >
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
