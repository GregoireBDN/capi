import { monthWord } from '@capi/shared/calendar'
import type { CsvRows } from '@capi/shared/csv-rows'
import { recognisedWords } from '@capi/shared/document-filing'
import { isPdfFile } from '@capi/shared/import-queue'
import { Button, cn, IconDisc, Spinner } from '@capi/ui'
import { CheckIcon, FileLockIcon, Maximize2Icon } from 'lucide-react'
import { PdfCover } from '#/components/documents'
import { Amount } from '#/components/transactions'
import type { Filed } from './use-filing'

/**
 * The document being filed (#1647), as it is: a PDF's first page, which its
 * key opens whole; an export as the operations it holds, never a page; a
 * padlock for one that cannot be opened.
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
        ) : (
          <Operations csv={csv} />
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

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** An export's operations, on a sheet that goes on under the edge. */
function Operations({ csv }: { csv?: CsvRows }) {
  if (!csv)
    return (
      <div className={cn(SHEET, 'grid place-items-center')}>
        <Spinner className="size-6" />
      </div>
    )
  const word = csv.rows.length > 0 ? 'opération' : 'ligne'
  return (
    <div
      className={cn(SHEET, 'space-y-[12px] px-[18px] pt-[14px] text-[16px]')}
    >
      <p className="flex items-baseline gap-[9px]">
        <span className="font-figure text-[42px] leading-none">
          {csv.count}
        </span>
        <span className="text-muted-foreground flex-1 truncate">
          {csv.count > 1 ? `${word}s` : word}
        </span>
        {csv.month && (
          <span className="text-muted-foreground">
            {capital(monthWord(csv.month))}
          </span>
        )}
      </p>
      {csv.rows.map(({ date, label, cents }, at) => (
        <p key={at} className="flex items-center gap-[11px]">
          <span className="text-muted-foreground w-[22px] text-right tabular-nums">
            {Number(date.slice(8))}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{label}</span>
          <Amount cents={cents} className="font-semibold" />
        </p>
      ))}
    </div>
  )
}

const SHEET = 'bg-card h-[400px] rounded-t-[24px] shadow-lg'
