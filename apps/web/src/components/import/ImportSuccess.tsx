import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Button, Card, CardContent } from '@capi/ui'
import { CircleCheckIcon, FolderLockIcon } from 'lucide-react'
import { toast } from '#/lib/toast'
import type { ImportDetailDto } from '#/api'
import { documentErrorMessage, fileDocument } from '#/components/documents'
import { ROUTES } from '#/lib/routes'
import {
  committedDetails,
  forReviewWords,
  pdfTitle,
} from '@capi/shared/import-preview'
import { REVIEW_SEARCH } from '@capi/shared/transaction-search'
import { formatPeriod, plural } from './format'
import type { CommitOutcome } from './ImportPreview'
import { useModuleOn } from '#/lib/modules'

interface ImportSuccessProps {
  outcome: CommitOutcome
  /** The file just imported, while it is in this page's memory. */
  file?: File
  /** « Suivant » while files of the same drop wait (#793). */
  anotherLabel?: string
  onAnother: () => void
}

export function ImportSuccess({
  outcome,
  file,
  anotherLabel,
  onAnother,
}: ImportSuccessProps) {
  const { detail, forReview } = outcome
  // The vault, with the documents module (#982).
  const documentsOn = useModuleOn('documents')
  const { counts } = detail
  const details = committedDetails(counts)

  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-4 text-center">
        <CircleCheckIcon className="text-success-foreground dark:text-success size-10" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Import terminé</h2>
          <p className="text-sm">
            {plural(
              counts.inserted,
              'opération ajoutée',
              'opérations ajoutées',
            )}{' '}
            à {detail.accountName}{' '}
            {formatPeriod(detail.periodStart, detail.periodEnd)}.
          </p>
          {details && (
            <p className="text-muted-foreground text-sm">{details}</p>
          )}
          {forReview > 0 && (
            <p className="text-sm">{forReviewWords(forReview)}</p>
          )}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <Button
            asChild
            variant={anotherLabel ? 'secondary' : 'primary'}
            outline={!!anotherLabel}
          >
            <Link to={ROUTES.transactions}>Voir les opérations</Link>
          </Button>
          {forReview > 0 && (
            <Button asChild variant="warning" outline>
              <Link to={ROUTES.transactions} search={REVIEW_SEARCH}>
                À revoir
              </Link>
            </Button>
          )}
          {file && isPdf(file) && documentsOn && (
            <KeepPdf file={file} detail={detail} />
          )}
          <Button
            variant={anotherLabel ? 'primary' : 'secondary'}
            ghost={!anotherLabel}
            onClick={onAnother}
          >
            {anotherLabel ?? 'Importer un autre fichier'}
          </Button>
        </div>
      </CardContent>
    </Card>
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
      <Button asChild variant="secondary" outline>
        <Link to={ROUTES.documents}>
          <FolderLockIcon aria-hidden />
          Dans le coffre
        </Link>
      </Button>
    )
  }
  return (
    <Button
      variant="secondary"
      outline
      loading={keep.isPending}
      onClick={() => keep.mutate()}
    >
      <FolderLockIcon aria-hidden />
      Garder le PDF
    </Button>
  )
}
