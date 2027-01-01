import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button, CardRow, CardRows, IconDisc, Spinner } from '@capi/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  FolderLockIcon,
  ShapesIcon,
} from 'lucide-react'
import { toast } from '#/lib/toast'
import type { AccountDto, ImportDetailDto } from '#/api'
import { documentErrorMessage, fileDocument } from '#/components/documents'
import { ROUTES } from '#/lib/routes'
import {
  addedWords,
  committedDetails,
  pdfTitle,
} from '@capi/shared/import-preview'
import { REVIEW_SEARCH } from '@capi/shared/transaction-search'
import { DoneCard } from './DoneCard'
import type { CommitOutcome } from './ImportPreview'
import { useModuleOn } from '#/lib/modules'

interface ImportSuccessProps {
  outcome: CommitOutcome
  /** The statement's account, once read. */
  account?: AccountDto
  /** The file just imported, while it is in this page's memory. */
  file?: File
  /** « Suivant » while files of the same drop wait (#793). */
  anotherLabel?: string
  onAnother: () => void
}

/**
 * A statement added: the full blue card with how many operations came in,
 * what waits in « À revoir », the PDF to keep in the vault (#789), then the
 * next statement or another file. « Suivant » is the card's key when others
 * wait; the operations are then the quiet way out.
 */
export function ImportSuccess({
  outcome,
  account,
  file,
  anotherLabel = 'Importer un autre fichier',
  onAnother,
}: ImportSuccessProps) {
  const { detail, forReview, columns } = outcome
  // The vault, with the documents module (#982).
  const documentsOn = useModuleOn('documents')
  const keeps = file && isPdf(file) && documentsOn
  const more = anotherLabel === 'Suivant'
  const see = <Link to={ROUTES.transactions}>Voir les opérations</Link>

  return (
    <div className="space-y-2">
      <DoneCard
        detail={detail}
        account={account}
        columns={columns}
        count={detail.counts.inserted}
        words={addedWords(detail.counts.inserted)}
        details={committedDetails(detail.counts)}
        action={
          more ? (
            <Button onClick={onAnother}>{anotherLabel}</Button>
          ) : (
            <Button asChild>{see}</Button>
          )
        }
      />
      {(forReview > 0 || keeps) && (
        <CardRows>
          {forReview > 0 && (
            <CardRow asChild className={ROW}>
              <Link to={ROUTES.transactions} search={REVIEW_SEARCH}>
                <RowDisc icon={<ShapesIcon />} />
                <span className="flex-1">À revoir</span>{' '}
                <span className="font-semibold tabular-nums">{forReview}</span>
                <ChevronRightIcon
                  aria-hidden
                  className="text-muted-foreground size-[20px]"
                />
              </Link>
            </CardRow>
          )}
          {keeps && <KeepPdf file={file} detail={detail} />}
        </CardRows>
      )}
      <div className="flex justify-center">
        {more ? (
          <Button asChild variant="secondary" ghost className="text-primary">
            {see}
          </Button>
        ) : (
          <Button
            variant="secondary"
            ghost
            className="text-primary"
            onClick={onAnother}
          >
            {anotherLabel}
          </Button>
        )}
      </div>
    </div>
  )
}

const ROW = 'min-h-[64px] w-full text-left text-base font-medium'

function RowDisc({ icon }: { icon: React.ReactNode }) {
  return (
    <IconDisc color="var(--primary)" tone="tint" size="lg">
      {icon}
    </IconDisc>
  )
}

export function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

/**
 * « Garder le PDF » (#789): the statement just imported goes to the vault,
 * on its account and month, linked to its import. The vault need not be
 * open: the server seals the file to the user's key until the next unlock.
 */
function KeepPdf({ file, detail }: { file: File; detail: ImportDetailDto }) {
  const keep = useMutation({
    mutationFn: () =>
      fileDocument({
        kind: 'bank_statement',
        title: pdfTitle(file.name),
        accountId: detail.accountId,
        importId: detail.id,
        periodStart: detail.periodStart ?? undefined,
        periodEnd: detail.periodEnd ?? undefined,
        file,
      }),
    onError: (error) => toast.error(documentErrorMessage(error)),
  })

  if (keep.isSuccess) {
    return (
      <CardRow asChild className={ROW}>
        <Link to={ROUTES.documents}>
          <RowDisc icon={<CheckIcon />} />
          Dans le coffre
        </Link>
      </CardRow>
    )
  }
  return (
    <CardRow asChild className={ROW}>
      <button
        type="button"
        disabled={keep.isPending}
        onClick={() => keep.mutate()}
      >
        <RowDisc icon={<FolderLockIcon />} />
        <span className="flex-1">Garder le PDF</span>
        {keep.isPending && <Spinner />}
      </button>
    </CardRow>
  )
}
