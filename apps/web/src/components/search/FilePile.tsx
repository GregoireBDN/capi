import { FileIcon, SheetIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { givenTitle } from '@capi/shared/given-files'
import {
  isPdfFile,
  isPhotoFile,
  isStatementFile,
} from '@capi/shared/import-queue'
import { PdfCover } from '#/components/documents'
import { PhotoPage } from '#/components/filing'
import type { Added } from '#/components/filing'

/** Where each page of a few lies, as held in a hand; the first on top. */
const FANNED = [
  'left-1/2 top-[16px] z-10 -translate-x-1/2',
  'left-[10px] top-[28px] -rotate-8',
  'right-[10px] top-[28px] rotate-8',
]

/**
 * What the user gave Capi, as their message (#1676, the owner's « Dans la
 * conversation »): on the right, blue, the top of each page and its name.
 */
export function FilePile({ files }: { files: readonly Added[] }) {
  const alone = files.length === 1
  return (
    <div className="bg-primary text-primary-foreground bubble-in ml-auto w-[196px] overflow-hidden rounded-[22px] rounded-br-[6px]">
      <div aria-hidden className="relative h-[132px] overflow-hidden">
        {files.slice(0, FANNED.length).map(({ key, file }, at) => (
          <Sheet
            key={key}
            file={file}
            className={cn('absolute shadow-lg', FANNED[at], {
              'h-[180px] w-[140px] rounded-t-[10px]': alone,
              'h-[136px] w-[96px] rounded-[9px]': !alone,
            })}
          />
        ))}
      </div>
      <p className="bg-primary relative z-20 line-clamp-2 px-[14px] py-[10px] text-[15px] leading-tight font-semibold wrap-anywhere">
        <span data-secret={alone ? '' : undefined}>
          {givenTitle(files.map(({ file }) => file))}
        </span>
        {alone && <span className="sr-only">, fichier donné à Capi</span>}
      </p>
    </div>
  )
}

/** The top of its page: a PDF's first one, a photo, a table, a plain sheet. */
function Sheet({ file, className }: { file: File; className: string }) {
  if (isPhotoFile(file)) return <PhotoPage file={file} className={className} />
  if (isPdfFile(file))
    return (
      <span className={cn('block overflow-hidden bg-white', className)}>
        <PdfCover file={file} />
      </span>
    )
  const table = isStatementFile(file)
  const Icon = table ? SheetIcon : FileIcon
  return (
    <span
      className={cn(
        // Paper: white in the dark too.
        'grid content-start justify-center bg-white pt-[34px]',
        table ? 'text-emerald-600' : 'text-primary',
        className,
      )}
    >
      <Icon className="size-[40px]" strokeWidth={1.6} />
    </span>
  )
}
