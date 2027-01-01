import { readRows } from '@capi/shared/csv-rows'
import { troubleWords } from '@capi/shared/import-errors'
import { isPdfFile } from '@capi/shared/import-queue'
import { stepName } from '@capi/shared/next-steps'
import { Button, cn, IconDisc } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { CheckIcon, FileWarningIcon, WifiOffIcon, XIcon } from 'lucide-react'
import { PdfCover } from '#/components/documents'
import { importQuery } from './api'
import { CsvSheet } from './CsvSheet'
import { removeStep } from './import-run'
import type { Step } from './import-run'

interface Trouble {
  message: string
  /** Whether it may pass: else its one key is « Retirer », without a ✕. */
  again: boolean
}

/**
 * The document of a step across the page, its name at its foot (the owner's
 * « Le document en grand », 2027-01-01, as « Ranger » shows it just before):
 * a PDF's first page, an export's operations; what is wrong, in its place,
 * when it could not be read.
 */
export function StepPoster({
  step,
  line,
  trouble,
}: {
  step: Step
  line: string
  trouble?: Trouble | null
}) {
  const { item, done } = step
  const wrong =
    trouble ??
    (item.kind === 'error' ? { message: item.message, again: false } : null)
  const shown = !wrong && item.kind !== 'kept'
  return (
    <div className={GROUND}>
      {shown && <Sheet step={step} />}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0',
          shown
            ? 'flex flex-wrap items-baseline justify-between gap-x-3 px-[22px] pb-[18px]'
            : 'top-0 grid place-content-center justify-items-center gap-1.5 p-6 text-center',
        )}
      >
        {!shown && <Sign wrong={wrong?.message} />}
        <h2 className="line-clamp-2 text-[24px] leading-tight font-semibold wrap-anywhere">
          {stepName(step)}
        </h2>
        <p
          role={wrong ? 'alert' : undefined}
          className={cn(
            'text-[18px]',
            shown ? 'text-primary font-semibold' : 'text-muted-foreground',
          )}
        >
          {wrong ? troubleWords(wrong.message).words : line}
        </p>
      </div>
      {done
        ? shown && (
            <IconDisc
              size="lg"
              color="var(--primary)"
              tone="solid"
              label="Fait"
              className="absolute top-[14px] right-[14px]"
            >
              <CheckIcon strokeWidth={2.8} />
            </IconDisc>
          )
        : (!wrong || wrong.again) && (
            <Button
              iconOnly
              variant="secondary"
              aria-label="Retirer"
              className="bg-card! absolute top-[14px] right-[14px] rounded-full shadow-md"
              onClick={() => removeStep(step.key)}
            >
              <XIcon />
            </Button>
          )}
    </div>
  )
}

const GROUND =
  'relative h-[calc(100svh-455px)] md:h-[calc(100svh-410px)] max-h-[640px] min-h-[260px] overflow-hidden rounded-[30px] bg-(--ground) [--ground:color-mix(in_oklab,var(--primary)_12%,var(--background))] dark:[--ground:color-mix(in_oklab,var(--primary)_20%,var(--background))]'

/** In the place of the page: why it is not there, or that it is filed. */
function Sign({ wrong }: { wrong?: string }) {
  if (wrong === undefined)
    return (
      <IconDisc
        size="hero"
        color="var(--primary)"
        tone="solid"
        label="Fait"
        className="mb-2.5"
      >
        <CheckIcon />
      </IconDisc>
    )
  return (
    <IconDisc size="hero" color="var(--primary)" tone="tint" className="mb-2.5">
      {troubleWords(wrong).offline ? <WifiOffIcon /> : <FileWarningIcon />}
    </IconDisc>
  )
}

/** The top of its first page, fading away under its name. */
function Sheet({ step: { item, importId } }: { step: Step }) {
  if (item.kind === 'kept') return null
  return (
    <>
      {/* Each side is left the room of the ✕. */}
      <div className="mx-auto w-[min(64%,100%-130px,26rem)] pt-[26px]">
        {isPdfFile(item.file) ? (
          <PdfCover file={item.file} className="rounded-t-[14px] shadow-lg" />
        ) : (
          <ReadSheet importId={importId} />
        )}
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[150px] bg-linear-to-b from-transparent to-(--ground) to-60%" />
    </>
  )
}

function ReadSheet({ importId }: { importId: string | null }) {
  const { data } = useQuery({
    ...importQuery(importId ?? ''),
    enabled: importId !== null,
  })
  return (
    <CsvSheet csv={data?.preview ? readRows(data.preview.rows) : undefined} />
  )
}
