import { withModule } from '#/lib/modules'
import { cn, Spinner } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PaperclipIcon, XIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import {
  RECEIPT_ACCEPT,
  RECEIPT_MAX_BYTES,
  ReceiptThumb,
  ReceiptViewer,
} from '#/components/documents/Receipt'
import {
  afterVaultChanged,
  documentErrorMessage,
  fileDocument,
  unlinkDocument,
} from '#/components/documents/queries'
import { afterRecurringChanged } from './queries'

export const PROOF_TITLE = 'Preuve de résiliation'

/**
 * Files `file` as the cancellation proof of `item` (#948): in the vault,
 * linked to the subscription, dated by its end so that Documents shows it
 * in « Résiliations » of that year. Its proof before, if any, stays in the
 * vault, unlinked.
 */
export function fileCancellationProof(
  item: Pick<RecurringItemDto, 'id' | 'name' | 'endedOn'>,
  file: File,
  endedOn: string | null = item.endedOn,
) {
  return fileDocument({
    kind: 'cancellation',
    title: `Résiliation ${item.name}`.slice(0, 120),
    recurringItemId: item.id,
    ...(endedOn && { periodStart: endedOn, periodEnd: endedOn }),
    file,
  })
}

/** A file picked under the 10 MB of the vault, else a toast. */
export function pickedFile(
  event: React.ChangeEvent<HTMLInputElement>,
): File | null {
  const chosen = event.target.files?.[0] ?? null
  event.target.value = ''
  if (chosen && chosen.size > RECEIPT_MAX_BYTES) {
    toast.error('Ce fichier dépasse 10 Mo.')
    return null
  }
  return chosen
}

/** A round key with its one-word caption (« A · Trois touches », #948). */
export const KEY =
  'focus-visible:ring-ring/50 grid size-8 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] active:scale-[0.97] disabled:opacity-50 [&_svg]:size-4'

/**
 * « Preuve » of a cancelled subscription (#948), the third key of its
 * card: a blue key that files a PDF or a photo at once; once kept, the
 * letter's tile (blurred under the lock, as receipts) that opens it, with
 * ✕ to take it off (it stays in Documents).
 */
export function ProofKey({
  item,
  proofId,
  disabled,
  onChange,
}: {
  item: RecurringItemDto
  proofId: string | null
  disabled?: boolean
  onChange: (id: string | null) => void
}) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const upload = useMutation({
    mutationFn: (file: File) => fileCancellationProof(item, file),
    onSuccess: async ({ id }) => {
      onChange(id)
      toast.success('Preuve rangée dans le coffre')
      await Promise.all([
        afterRecurringChanged(queryClient),
        afterVaultChanged(queryClient),
      ])
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  const unlink = useMutation({
    mutationFn: (id: string) => unlinkDocument(id),
    onSuccess: async () => {
      onChange(null)
      toast.success('Preuve retirée, gardée dans Documents')
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  return (
    <span className="shrink-0">
      {proofId === null ? (
        <>
          <button
            type="button"
            aria-label="Preuve"
            disabled={disabled || upload.isPending}
            className={cn(KEY, 'bg-primary text-primary-foreground shadow-md')}
            onClick={() => input.current?.click()}
          >
            {upload.isPending ? <Spinner /> : <PaperclipIcon aria-hidden />}
          </button>
          <input
            ref={input}
            type="file"
            accept={RECEIPT_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-label={PROOF_TITLE}
            onChange={(event) => {
              const file = pickedFile(event)
              if (file) upload.mutate(file)
            }}
          />
        </>
      ) : (
        <span className="relative">
          <button
            type="button"
            aria-label={`Voir la ${PROOF_TITLE.toLowerCase()}`}
            className="focus-visible:ring-ring/50 block rounded-lg outline-none focus-visible:ring-[3px]"
            onClick={() => setViewing(proofId)}
          >
            <ReceiptThumb locked letter small />
          </button>
          <button
            type="button"
            aria-label={`Retirer la ${PROOF_TITLE.toLowerCase()}`}
            disabled={unlink.isPending}
            className="bg-muted touch-hitbox absolute -top-1 -right-1 grid size-4 place-items-center rounded-full shadow"
            onClick={() => unlink.mutate(proofId)}
          >
            <XIcon className="size-2.5" aria-hidden />
          </button>
        </span>
      )}
      <ReceiptViewer
        id={viewing}
        title={PROOF_TITLE}
        onOpenChange={(open) => !open && setViewing(null)}
      />
    </span>
  )
}

/**
 * The proof of the item open in the editor: its saved one, then what was
 * filed or taken off while it is open (the editor holds a snapshot).
 */
export function useProofId(item: RecurringItemDto | null) {
  const [proofId, setProofId] = useState<string | null>(null)
  useEffect(() => {
    setProofId(item?.cancellationProofId ?? null)
  }, [item?.id, item?.cancellationProofId])
  return [proofId, setProofId] as const
}

/** `ProofKey` while the documents module is on (#982), for the core screens. */
export const ProofKeyIfOn = withModule('documents', ProofKey)
