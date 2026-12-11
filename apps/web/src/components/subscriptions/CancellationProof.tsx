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
  'focus-visible:ring-ring/50 grid size-13 place-items-center rounded-full outline-none focus-visible:ring-[3px] active:scale-[0.97] disabled:opacity-50 [&_svg]:size-5'
export const KEY_CAPTION = 'text-muted-foreground text-xs'
/** Where a key sits: as tall as the proof's tile, so the captions line up. */
export const KEY_SLOT = 'grid h-14 place-items-center'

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
    <div className="flex flex-col items-center gap-1.5">
      <span className={KEY_SLOT}>
        {proofId === null ? (
          <>
            <button
              type="button"
              aria-label="Preuve"
              disabled={disabled || upload.isPending}
              className={cn(
                KEY,
                'bg-primary text-primary-foreground shadow-md',
              )}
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
              <ReceiptThumb locked letter />
            </button>
            <button
              type="button"
              aria-label={`Retirer la ${PROOF_TITLE.toLowerCase()}`}
              disabled={unlink.isPending}
              className="bg-muted touch-hitbox absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full shadow"
              onClick={() => unlink.mutate(proofId)}
            >
              <XIcon className="size-3" aria-hidden />
            </button>
          </span>
        )}
      </span>
      <span aria-hidden className={KEY_CAPTION}>
        Preuve
      </span>
      <ReceiptViewer
        id={viewing}
        title={PROOF_TITLE}
        onOpenChange={(open) => !open && setViewing(null)}
      />
    </div>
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
