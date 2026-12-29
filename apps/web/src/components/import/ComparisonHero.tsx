import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import {
  COMPARISON_TINTS,
  comparisonTotals,
  inCommonWords,
  monthColumns,
} from '@capi/shared/source-comparison'
import { FileUpIcon, LinkIcon } from 'lucide-react'
import type { ComparedMonthDto, ImportDetailDto } from '#/api'
import { StuckDiscs } from '#/components/brand'

/** Capi's blue, pale on the card's own colour. */
const tint = (percent: number) =>
  `color-mix(in oklab, var(--primary) ${percent}%, var(--card))`
const SURFACE = tint(COMPARISON_TINTS.card)
/** A month's column: its foot holds its two lines, then its share. */
const COLUMN = { foot: 46, grows: 48 }

/** The new source: the bank's logo or its initial, a file's icon. */
function SourceMark({ detail }: { detail: ImportDetailDto }) {
  if (detail.source !== 'bank_connection')
    return <FileUpIcon className="text-chart-7 size-[44px]" />
  const logo = bankLogo(detail.fileName)
  if (logo)
    return (
      <img
        src={`/banks/${logo}.png`}
        alt=""
        className={logoFillsDisc(logo) ? 'size-full' : 'size-[68px]'}
      />
    )
  return (
    <span className="font-figure text-[52px] leading-none text-[#2f63e1]">
      {detail.fileName.charAt(0).toUpperCase()}
    </span>
  )
}

/**
 * The top of the comparison (the owner's « Carte bleue », #1526, made pale): Capi's disc
 * stuck to the new source's, how many operations they share, and a column per
 * month compared. One hue, Capi's blue.
 */
export function ComparisonHero({
  detail,
  months,
}: {
  detail: ImportDetailDto
  months: ComparedMonthDto[]
}) {
  const { both } = comparisonTotals(months)
  return (
    <section
      aria-label={inCommonWords(both)}
      className="overflow-hidden rounded-[1.5rem] px-5 pt-4 max-[350px]:px-3.5"
      style={{ background: SURFACE }}
    >
      <StuckDiscs
        other={<SourceMark detail={detail} />}
        otherClassName="bg-white"
        sign={<LinkIcon strokeWidth={2.8} />}
        wide
        behind={SURFACE}
      />
      <div
        aria-hidden
        className="-mt-1 flex items-end justify-between gap-3 whitespace-nowrap max-[350px]:gap-1"
      >
        <p className="pb-3">
          <span className="font-figure block text-[76px] leading-[0.9] max-[350px]:text-[56px]">
            {both}
          </span>
          <span className="block text-sm font-medium max-[350px]:text-[13px]">
            en commun
          </span>
        </p>
        <ul className="flex items-end gap-2 max-[350px]:gap-1">
          {monthColumns(months).map((column) => (
            <li
              key={column.month}
              className="flex w-[52px] flex-col items-center gap-1 rounded-t-[14px] pt-2 max-[350px]:w-[40px] sm:w-[84px]"
              style={{
                height: COLUMN.foot + column.share * COLUMN.grows,
                background: tint(
                  COMPARISON_TINTS.column.least +
                    column.share * COMPARISON_TINTS.column.grows,
                ),
              }}
            >
              <span className="font-figure text-[22px] leading-none">
                {column.both}
              </span>
              <span className="text-[12px]">{column.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
