import { isPdfFile, isPhotoFile } from '@capi/shared/import-queue'
import { SheetIcon } from 'lucide-react'
import { PdfCover } from '#/components/documents'
import { PhotoPage } from './PhotoPage'

/** A document in a row: its first page, its photo, an export's green table. */
export function DocumentThumb({ file }: { file: File }) {
  if (isPdfFile(file))
    return (
      <span className="block h-[70px] w-[54px] shrink-0 overflow-hidden rounded-[9px] bg-white shadow-md">
        <PdfCover file={file} />
      </span>
    )
  if (isPhotoFile(file))
    return (
      <PhotoPage
        file={file}
        className="h-[70px] w-[54px] shrink-0 rounded-[9px] shadow-md"
      />
    )
  return (
    <span
      aria-hidden
      className="text-chart-3 bg-chart-3/15 grid h-[70px] w-[54px] shrink-0 place-items-center rounded-[9px]"
    >
      <SheetIcon className="size-[24px]" />
    </span>
  )
}
