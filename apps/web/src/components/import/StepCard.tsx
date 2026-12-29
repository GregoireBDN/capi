import { readRows } from '@capi/shared/csv-rows'
import { isPdfFile } from '@capi/shared/import-queue'
import { shownStep, stepTitle } from '@capi/shared/next-steps'
import type { NextSteps } from '@capi/shared/next-steps'
import { useQuery } from '@tanstack/react-query'
import type { AccountDto } from '#/api'
import { PdfCover } from '#/components/documents'
import { importQuery } from './api'
import { CsvSheet } from './CsvSheet'
import type { Step } from './import-run'
import { PALE_CARD } from './pale-blue'
import { StepBody } from './StepBody'
import { lineOf, StepDisc } from './step-look'

/**
 * The step on screen (#1648): the document, then what it is and what is left
 * to do of it, across the page. One at a time (the owner, 2026-12-29).
 */
export function StepCard({
  list,
  accounts,
  alone = false,
}: {
  list: NextSteps<File>
  accounts: readonly AccountDto[]
  /** One file on Relevés: its preview opens as soon as it is read. */
  alone?: boolean
}) {
  const step = shownStep(list)
  if (!step) return null
  return (
    <div
      className="overflow-hidden rounded-[30px]"
      style={{ background: PALE_CARD }}
    >
      <Picture step={step} />
      <div className="bg-card relative space-y-4 rounded-[30px] p-[18px] shadow-[0_-6px_24px_-12px_rgb(0_0_0/0.18)]">
        <div className="flex items-center gap-3.5">
          <StepDisc step={step} />
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 font-semibold wrap-anywhere">
              {stepTitle(step)}
            </h2>
            <p className="text-muted-foreground text-sm">
              {lineOf(step, list, accounts)}
            </p>
          </div>
        </div>
        {!step.done && (
          <StepBody
            key={step.key}
            step={step}
            accounts={accounts}
            alone={alone}
          />
        )}
      </div>
    </div>
  )
}

/** The top of its first page, an export's operations; else nothing. */
function Picture({ step: { item, importId } }: { step: Step }) {
  if (item.kind === 'kept' || item.kind === 'error') return null
  return (
    <div className="-mb-[30px] h-[236px] max-h-[28svh] min-h-[150px] overflow-hidden pt-[22px]">
      <div className="mx-auto w-[80%] max-w-[24rem]">
        {isPdfFile(item.file) ? (
          <PdfCover file={item.file} className="rounded-t-[14px] shadow-lg" />
        ) : (
          <ReadSheet importId={importId} />
        )}
      </div>
    </div>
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
