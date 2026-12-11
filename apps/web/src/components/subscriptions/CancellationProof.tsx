import { Button } from '@capi/ui'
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

/**
 * « Preuve » of a cancelled subscription (#948), in its editor's
 * « Résilié » alert: a button that files a PDF or a photo at once, then
 * the letter's tile (blurred under the lock, as receipts) that opens it,
 * with ✕ to take it off (it stays in Documents).
 */
export function CancellationProofButton({
  item,
  disabled,
  onFiled,
}: {
  item: RecurringItemDto
  disabled?: boolean
  onFiled: (id: string) => void
}) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const upload = useMutation({
    mutationFn: (file: File) => fileCancellationProof(item, file),
    onSuccess: async ({ id }) => {
      onFiled(id)
      toast.success('Preuve rangée dans le coffre')
      await Promise.all([
        afterRecurringChanged(queryClient),
        afterVaultChanged(queryClient),
      ])
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  return (
    <>
      <Button
        type="button"
        size="sm"
        outline
        variant="secondary"
        iconStart={<PaperclipIcon />}
        loading={upload.isPending}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        Preuve
      </Button>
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
  )
}

/** The proof kept: its tile (opens it) and ✕ (takes it off). */
export function CancellationProofTile({
  proofId,
  onRemoved,
}: {
  proofId: string
  onRemoved: () => void
}) {
  const queryClient = useQueryClient()
  const [viewing, setViewing] = useState<string | null>(null)
  const unlink = useMutation({
    mutationFn: () => unlinkDocument(proofId),
    onSuccess: async () => {
      onRemoved()
      toast.success('Preuve retirée, gardée dans Documents')
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(documentErrorMessage(error)),
  })
  return (
    <div className="flex items-center gap-3 pt-2">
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
          onClick={() => unlink.mutate()}
        >
          <XIcon className="size-3" aria-hidden />
        </button>
      </span>
      <span className="text-foreground font-medium">{PROOF_TITLE}</span>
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
