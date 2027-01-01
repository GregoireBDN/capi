import { recognisedWords } from '@capi/shared/document-filing'
import { isPdfFile, isPhotoFile } from '@capi/shared/import-queue'
import { Button, cn, IconDisc } from '@capi/ui'
import { CheckIcon, FileLockIcon, Maximize2Icon } from 'lucide-react'
import { PdfCover } from '#/components/documents'
import { CsvSheet } from '#/components/import'
import { PhotoPage } from './PhotoPage'
import type { Filed } from './use-filing'

/**
 * The document being filed (#1647), as it is: a PDF's first page, which its
 * key opens whole; a photo; an export as the operations it holds, never a
 * page; a padlock for one that cannot be opened.
 */
export function DocumentPreview({
  filed: { file, document, csv },
  onOpen,
}: {
  filed: Filed
  onOpen: () => void
}) {
  const pill = recognisedWords(document)
  const pdf = isPdfFile(file)
  if (document?.kind === 'blocked')
    return (
      <div className={cn(GROUND, 'grid place-content-center gap-4 p-6')}>
        <IconDisc size="hero" color="var(--primary)" className="mx-auto">
          <FileLockIcon />
        </IconDisc>
        <p className="text-center font-semibold text-balance">
          {document.reason}
        </p>
      </div>
    )
  return (
    <div className={GROUND}>
      <div
        className={cn(
          'mx-auto w-[84%] max-w-[26rem]',
          // Clear of what Capi recognised.
          pill ? 'pt-[56px]' : 'pt-[26px]',
        )}
      >
        {pdf ? (
          <PdfCover file={file} className="rounded-t-[14px] shadow-lg" />
        ) : isPhotoFile(file) ? (
          <PhotoPage
            file={file}
            className="h-[400px] rounded-t-[14px] shadow-lg"
          />
        ) : (
          <CsvSheet csv={csv} />
        )}
      </div>
      {pill && (
        <span className="bg-primary text-primary-foreground absolute top-[12px] left-[12px] flex h-[34px] items-center gap-[7px] rounded-full pr-[14px] pl-[10px] text-[16px] font-semibold">
          <CheckIcon aria-hidden className="size-[17px]" strokeWidth={2.8} />
          {pill}
        </span>
      )}
      {pdf && (
        <Button
          iconOnly
          variant="secondary"
          aria-label="Voir le document en grand"
          className="bg-card! absolute right-[12px] bottom-[12px] rounded-full shadow-md"
          onClick={onOpen}
        >
          <Maximize2Icon />
        </Button>
      )}
    </div>
  )
}

const GROUND =
  'relative h-[292px] max-h-[29svh] min-h-[168px] overflow-hidden rounded-[30px] bg-[color-mix(in_oklab,var(--primary)_12%,var(--background))] dark:bg-[color-mix(in_oklab,var(--primary)_20%,var(--background))]'
