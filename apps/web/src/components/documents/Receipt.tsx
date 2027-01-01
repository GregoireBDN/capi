import { withModule } from '#/lib/modules'
import {
  cn,
  SettingDisc,
  Sheet,
  SheetContent,
  Spinner,
  useIsMobile,
} from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import {
  CameraIcon,
  FileTextIcon,
  LockIcon,
  PaperclipIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import { documentsControllerRead } from '#/api/sdk.gen'
import { useAuth } from '#/lib/auth-context'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { formatSize } from '@capi/shared/documents'
import { VaultClosed } from './VaultClosed'
import { PdfPages } from './PdfViewer'
import { documentFileUrl, documentsQuery, vaultQuery } from './queries'

/** 10 MB, as the vault (#789). */
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024

/** What « Fichier » offers: a PDF or a photo (#889). */
export const RECEIPT_ACCEPT =
  'application/pdf,.pdf,image/jpeg,image/png,image/webp,image/heic,.heic'

/**
 * A receipt drawn, never its content: what a receipt kept in the closed
 * vault looks like, blurred under its lock (#889, « B · Sous le montant »).
 */
function TicketDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 80" className={className} aria-hidden="true">
      <rect width="60" height="80" fill="#fbfaf6" />
      {[12, 20, 28, 36, 44].map((y, i) => (
        <g key={y} fill="#9c968a">
          <rect x="8" y={y} width={i % 2 ? 26 : 32} height="3" rx="1.5" />
          <rect x="44" y={y} width="8" height="3" rx="1.5" />
        </g>
      ))}
      <g fill="#4a463e">
        <rect x="8" y="56" width="20" height="5" rx="2" />
        <rect x="38" y="56" width="14" height="5" rx="2" />
      </g>
      <rect x="8" y="68" width="44" height="3" rx="1.5" fill="#b8b2a4" />
    </svg>
  )
}

/**
 * A letter drawn, never its content: what a cancellation proof kept in the
 * closed vault looks like, blurred under its lock (#948).
 */
function LetterDrawing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 80" className={className} aria-hidden="true">
      <rect width="60" height="80" fill="#fbfaf6" />
      <rect x="8" y="8" width="16" height="6" rx="2" fill="#4a463e" />
      <rect x="36" y="18" width="16" height="3" rx="1.5" fill="#9c968a" />
      <rect x="36" y="23" width="12" height="3" rx="1.5" fill="#9c968a" />
      {[36, 42, 48, 54].map((y, i) => (
        <rect
          key={y}
          x="8"
          y={y}
          width={i === 3 ? 28 : 44}
          height="3"
          rx="1.5"
          fill="#b8b2a4"
        />
      ))}
      <path
        d="M34 68c3-4 5 3 8-1s4 2 8-1"
        stroke="#4a463e"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** The receipt's tile: the photo chosen, a PDF glyph, or the locked drawing. */
export function ReceiptThumb({
  preview,
  locked,
  letter = false,
  small = false,
}: {
  /** A photo just chosen, as a `data:` URL (the CSP allows no `blob:`). */
  preview?: string | null
  locked?: boolean
  /** A letter (a cancellation proof, #948) rather than a ticket. */
  letter?: boolean
  /** A row's size (the cancelled card, #948). */
  small?: boolean
}) {
  return (
    <span
      className={cn(
        'relative block shrink-0 overflow-hidden rounded-lg bg-[#d8d3c6] shadow-md',
        small ? 'h-10 w-8' : 'size-14',
      )}
    >
      {preview ? (
        <img
          src={preview}
          alt=""
          className="size-full object-cover object-top"
        />
      ) : locked ? (
        <>
          {letter ? (
            <LetterDrawing className="size-full scale-105 blur-[1.5px]" />
          ) : (
            <TicketDrawing className="size-full scale-105 blur-[1.5px]" />
          )}
          <span className="absolute inset-0 grid place-items-center">
            <span
              className={cn(
                'bg-background/85 text-foreground grid place-items-center rounded-full shadow',
                small ? 'size-4' : 'size-6',
              )}
            >
              <LockIcon className={small ? 'size-2.5' : 'size-3'} aria-hidden />
            </span>
          </span>
        </>
      ) : (
        <span className="bg-muted text-muted-foreground grid size-full place-items-center">
          <FileTextIcon className="size-6" aria-hidden />
        </span>
      )}
    </span>
  )
}

/** A photo's `data:` URL, read once per file. */
export function usePhoto(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    setUrl(null)
    if (!file || !file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = () =>
      setUrl(typeof reader.result === 'string' ? reader.result : null)
    reader.readAsDataURL(file)
    return () => reader.abort()
  }, [file])
  return url
}

export const PILL =
  'track-surface focus-within:ring-ring/50 relative flex h-9 cursor-pointer items-center gap-2 rounded-full px-4 text-sm focus-within:ring-[3px] active:scale-[0.98]'

/** A round key of the receipt row: the camera, or a file. */
const RECEIPT_KEY =
  'flat-fill text-primary focus-within:ring-ring/50 touch-hitbox relative grid size-[40px] shrink-0 cursor-pointer place-items-center rounded-full [--fill:var(--primary)] focus-within:ring-[3px] active:scale-[0.96]'

/**
 * « Reçu » of the expense's options (#889; a row of the white card since
 * #1246, the owner's « Lignes blanches »): two round keys, the phone's
 * camera (`capture`: no `getUserMedia`, so `Permissions-Policy: camera=()`
 * stays) and a file (a PDF or a photo); once chosen or kept, its tile with
 * ✕ in their place. Nothing is sent before the editor's ✓.
 */
function ReceiptField({
  savedId,
  file,
  detached,
  onPick,
  onRemove,
  onOpen,
}: {
  /** The receipt the operation has (`receiptId`). */
  savedId: string | null
  /** A file chosen, filed at ✓. */
  file: File | null
  /** ✕ on the kept receipt: taken off at ✓, kept in the vault. */
  detached: boolean
  onPick: (file: File) => void
  onRemove: () => void
  onOpen: (id: string) => void
}) {
  const preview = usePhoto(file)

  function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    if (chosen.size > RECEIPT_MAX_BYTES) {
      toast.error('Ce fichier dépasse 10 Mo')
      return
    }
    onPick(chosen)
  }

  const kept = savedId !== null && !detached
  const tile = <ReceiptThumb preview={preview} locked={!file} small />
  return (
    <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
      <SettingDisc icon={CameraIcon} color="var(--chart-3)" />
      <span className="flex min-w-0 flex-1 flex-col py-2">
        <span>Reçu</span>
        {file && (
          <span className="text-muted-foreground text-[13px]">
            {file.type === 'application/pdf' ? 'PDF' : 'Photo'} ·{' '}
            {formatSize(file.size)}
          </span>
        )}
      </span>
      {file || kept ? (
        <span className="relative mr-1">
          {file ? (
            tile
          ) : (
            <button
              type="button"
              aria-label="Voir le justificatif"
              className="focus-visible:ring-ring/50 block rounded-lg outline-none focus-visible:ring-[3px]"
              onClick={() => onOpen(savedId!)}
            >
              {tile}
            </button>
          )}
          <button
            type="button"
            aria-label="Retirer le justificatif"
            className="bg-muted touch-hitbox absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full shadow"
            onClick={onRemove}
          >
            <XIcon className="size-3" aria-hidden />
          </button>
        </span>
      ) : (
        <>
          <label className={RECEIPT_KEY} title="Photo">
            <CameraIcon className="size-[18px]" aria-hidden />
            <span className="sr-only">Photo</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={pick}
            />
          </label>
          <label className={RECEIPT_KEY} title="Fichier">
            <PaperclipIcon className="size-[18px]" aria-hidden />
            <span className="sr-only">Fichier</span>
            <input
              type="file"
              accept={RECEIPT_ACCEPT}
              className="sr-only"
              onChange={pick}
            />
          </label>
        </>
      )}
    </div>
  )
}

/** A file read as a `data:` URL (the CSP allows no `blob:` image). */
function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('read'))
    reader.readAsDataURL(blob)
  })
}

/**
 * The photo, read through the API client (not an `<img src>` on the API:
 * the dev server takes an image request for an asset of its own) and kept
 * only while shown.
 */
function ReceiptPhoto({ id, title }: { id: string; title: string }) {
  const photo = useQuery({
    queryKey: ['vault', 'receipt', id],
    queryFn: async () => {
      const blob: unknown = await unwrap(
        documentsControllerRead({
          path: { id },
          parseAs: 'blob',
          throwOnError: false,
        }),
      )
      if (!(blob instanceof Blob)) throw new ApiRequestError(null, null)
      return dataUrl(blob)
    },
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  })
  if (photo.isPending)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    )
  if (!photo.data)
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        Photo illisible ici.
      </p>
    )
  return (
    <img
      src={photo.data}
      alt={title || 'Justificatif'}
      className="mx-auto max-h-[80svh] rounded-lg object-contain shadow-md"
    />
  )
}

/**
 * A receipt kept in the vault (#889): the vault's lock first when it is
 * closed (« Ouvrir », as on Documents), then the photo or the PDF.
 */
export function ReceiptViewer({
  id,
  onOpenChange,
  title = 'Justificatif',
}: {
  id: string | null
  onOpenChange: (open: boolean) => void
  /** The sheet's title: « Preuve de résiliation » for a subscription (#948). */
  title?: string
}) {
  const isMobile = useIsMobile()
  const { user } = useAuth()
  const vault = useQuery({ ...vaultQuery, enabled: id !== null })
  const open = vault.data?.open === true
  const documents = useQuery({
    ...documentsQuery,
    enabled: id !== null && open,
  })
  const document = documents.data?.find((doc) => doc.id === id)
  return (
    <Sheet open={id !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side={editorSide(isMobile)}
        className={cn(
          'gap-0',
          // As tall as a panel goes, from before the document is drawn.
          'data-[side=center]:h-[calc(100svh-2rem)] data-[side=editor]:h-(--panel-most)',
        )}
      >
        <EditorHeader title={title} />
        <SheetScroll className="px-2 pb-6">
          {vault.data && !open && (
            <VaultClosed status={vault.data} email={user?.email ?? ''} />
          )}
          {(vault.isPending || (open && documents.isPending)) && (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          )}
          {open && id && document?.mediaType === 'application/pdf' && (
            <PdfPages url={documentFileUrl(id)} zoomed={false} />
          )}
          {open &&
            id &&
            document &&
            document.mediaType !== 'application/pdf' && (
              <ReceiptPhoto id={id} title={document.title || title} />
            )}
        </SheetScroll>
      </SheetContent>
    </Sheet>
  )
}

/** `ReceiptField` while the documents module is on (#982), for the core screens. */
export const ReceiptFieldIfOn = withModule('documents', ReceiptField)
