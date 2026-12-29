import { useMutation } from '@tanstack/react-query'
import {
  Button,
  Card,
  CardContent,
  cn,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
} from '@capi/ui'
import {
  CheckIcon,
  FileQuestionIcon,
  FileSpreadsheetIcon,
  FileWarningIcon,
  FolderLockIcon,
  LandmarkIcon,
  ReceiptEuroIcon,
  SparklesIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from '#/lib/toast'
import { importsControllerPreview } from '#/api'
import type { AccountDto, ImportDetailDto } from '#/api'
import { AskButton } from '#/components/access'
import { documentErrorMessage, fileDocument } from '#/components/documents'
import { PayslipEditor } from '#/components/payslips'
import { unwrap } from './api'
import { isPdfFile, queueLabel } from '@capi/shared/import-queue'
import type { QueueItem as Queued } from '@capi/shared/import-queue'
import { uploadErrorMessage } from './errors'
import { pdfTitle } from '@capi/shared/import-preview'
import { accountLabel } from '@capi/shared/statements'
import { ModuleGate, useModuleOn } from '#/lib/modules'

type QueueItem = Queued<File>

const ICONS: Record<QueueItem['kind'], ReactNode> = {
  statement: <LandmarkIcon />,
  payslip: <ReceiptEuroIcon />,
  unknown: <FileQuestionIcon />,
  error: <FileWarningIcon />,
}

function iconOf(item: QueueItem): ReactNode {
  if (item.kind === 'statement' && !isPdfFile(item.file)) {
    return <FileSpreadsheetIcon />
  }
  return ICONS[item.kind]
}

/** Tint of an entry's disc: what it is, at a glance. */
const TINT: Record<QueueItem['kind'], string> = {
  statement: 'bg-primary/12 text-primary',
  payslip: 'bg-chart-income/15 text-chart-income',
  unknown: 'bg-warning/15 text-warning-foreground dark:text-warning',
  error: 'bg-destructive/12 text-destructive',
}

/**
 * The files of a drop, one disc each (#793): done ones ticked, the one open
 * ringed, the rest waiting. Shown only when there is more than one.
 */
export function QueueStrip({
  items,
  at,
}: {
  items: readonly QueueItem[]
  at: number
}) {
  return (
    <ol
      aria-label="Documents déposés"
      className="flex flex-wrap items-center gap-2"
    >
      {items.map((item, index) => {
        const done = index < at
        const current = index === at
        return (
          <li
            key={index}
            aria-current={current ? 'step' : undefined}
            aria-label={`${queueLabel(item)}${done ? ', fait' : ''}`}
            className={cn(
              'grid size-9 place-items-center rounded-full transition-opacity [&_svg]:size-4',
              done
                ? 'bg-success/15 text-success-foreground dark:text-success'
                : TINT[item.kind],
              current &&
                'ring-primary ring-offset-background ring-2 ring-offset-2',
              !done && !current && 'opacity-50',
            )}
          >
            {done ? <CheckIcon /> : iconOf(item)}
          </li>
        )
      })}
      <li className="text-muted-foreground ml-1 text-sm tabular-nums">
        {Math.min(at + 1, items.length)} / {items.length}
      </li>
    </ol>
  )
}

/** The head of an entry's card: its disc, a word, the file's name. */
function ItemHead({ item, title }: { item: QueueItem; title?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden
        className={cn(
          'grid size-11 shrink-0 place-items-center rounded-full [&_svg]:size-5',
          TINT[item.kind],
        )}
      >
        {iconOf(item)}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{title ?? queueLabel(item)}</span>
        <span className="text-muted-foreground block truncate text-sm">
          {item.file.name}
        </span>
      </span>
    </div>
  )
}

/**
 * A statement of the queue: straight to its preview when its account is
 * known, else « Quel compte ? » with the accounts of its kind.
 */
export function StatementStep({
  item,
  accounts,
  onPreview,
  onSkip,
}: {
  item: Extract<QueueItem, { kind: 'statement' }>
  accounts: readonly AccountDto[]
  onPreview: (detail: ImportDetailDto, file: File) => void
  onSkip: () => void
}) {
  const [accountId, setAccountId] = useState(item.accountId)
  const preview = useMutation({
    mutationFn: (to: string) =>
      unwrap(
        importsControllerPreview({
          body: {
            file: item.file,
            accountId: to,
            ...(item.statement !== undefined && { statement: item.statement }),
          },
          throwOnError: false,
        }),
      ),
    onSuccess: (detail) => onPreview(detail, item.file),
  })
  const run = preview.mutate
  useEffect(() => {
    if (accountId) run(accountId)
  }, [accountId, run])

  if (preview.isError) {
    return (
      <StepCard item={item} next={onSkip}>
        <p className="text-destructive text-sm">
          {uploadErrorMessage(preview.error)}
        </p>
      </StepCard>
    )
  }
  if (accountId) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-6">
          <Spinner className="size-6" />
          <span className="font-semibold" role="status">
            Analyse du fichier…
          </span>
        </CardContent>
      </Card>
    )
  }
  const choices = accounts.filter(
    (a) => !item.accountKind || a.type === item.accountKind,
  )
  return (
    <StepCard
      item={item}
      title="Quel compte ?"
      next={onSkip}
      nextLabel="Passer"
    >
      <div role="group" aria-label="Comptes" className="flex flex-wrap gap-2">
        {(choices.length > 0 ? choices : accounts).map((a, _, shown) => (
          <Button
            key={a.id}
            variant="secondary"
            outline
            className="rounded-full"
            onClick={() => setAccountId(a.id)}
          >
            {accountLabel(a, shown)}
          </Button>
        ))}
      </div>
    </StepCard>
  )
}

/** A payslip of the queue: its sheet opens, read; closing it goes on. */
export function PayslipStep({
  item,
  onDone,
}: {
  item: Extract<QueueItem, { kind: 'payslip' }>
  onDone: () => void
}) {
  const [open, setOpen] = useState(true)
  // Without the salary module (#982), a payslip is a PDF like any.
  if (!useModuleOn('salary')) {
    return <UnknownStep item={{ ...item, kind: 'unknown' }} onNext={onDone} />
  }
  return (
    <>
      <StepCard item={item} next={onDone}>
        <Button variant="secondary" outline onClick={() => setOpen(true)}>
          Ouvrir la fiche
        </Button>
      </StepCard>
      <PayslipEditor
        open={open}
        pdf={item.file}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) onDone()
        }}
      />
    </>
  )
}

/**
 * A PDF Capi cannot read (#793): never guessed. Claude reads it through
 * the Capi connector; the PDF can still go to the vault.
 */
export function UnknownStep({
  item,
  onNext,
}: {
  item: Extract<QueueItem, { kind: 'unknown' | 'error' }>
  onNext: () => void
}) {
  // The vault, with the documents module (#982).
  const documentsOn = useModuleOn('documents')
  const keep = useMutation({
    mutationFn: () =>
      fileDocument({
        kind: 'other',
        title: pdfTitle(item.file.name, 'Document'),
        file: item.file,
      }),
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  if (item.kind === 'error') {
    return (
      <StepCard item={item} next={onNext}>
        <p className="text-destructive text-sm">{item.message}</p>
      </StepCard>
    )
  }
  return (
    <StepCard
      item={item}
      title="Illisible pour Capi"
      next={onNext}
      extra={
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
          {isPdfFile(item.file) && documentsOn && (
            <Button
              variant="secondary"
              outline
              loading={keep.isPending}
              disabled={keep.isSuccess}
              onClick={() => keep.mutate()}
            >
              <FolderLockIcon aria-hidden />
              {keep.isSuccess ? 'Dans le coffre' : 'Garder le PDF'}
            </Button>
          )}
        </>
      }
    />
  )
}

/** The Claude route, one tap away: three short steps in a popover. */
function ClaudeSteps() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="primary" iconStart={<SparklesIcon />}>
          Passer par Claude
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72">
        <ol className="space-y-2 text-sm">
          {['Ouvrez Claude', 'Joignez ce PDF', 'Validez l’aperçu'].map(
            (step, index) => (
              <li key={index} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className="bg-primary/10 text-primary grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums"
                >
                  {index + 1}
                </span>
                {step}
              </li>
            ),
          )}
        </ol>
      </PopoverContent>
    </Popover>
  )
}

function StepCard({
  item,
  title,
  children,
  extra,
  next,
  nextLabel = 'Suivant',
}: {
  item: QueueItem
  title?: string
  children?: ReactNode
  extra?: ReactNode
  next: () => void
  nextLabel?: string
}) {
  return (
    <Card>
      <CardContent className="space-y-4">
        <ItemHead item={item} title={title} />
        {children}
        <div className="flex flex-col gap-2 sm:flex-row">
          {extra}
          <Button variant="secondary" ghost onClick={next}>
            {nextLabel}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
