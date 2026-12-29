import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import {
  COMPARISON_FILLS,
  comparisonTotals,
  inCommonWords,
  monthColumns,
} from '@capi/shared/source-comparison'
import { FileUpIcon, LinkIcon } from 'lucide-react'
import type { ComparedMonthDto, ImportDetailDto } from '#/api'
import { StuckDiscs } from '#/components/brand'

const { from, to } = COMPARISON_FILLS.common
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
    <span
      className="font-figure text-[52px] leading-none"
      style={{ color: from }}
    >
      {detail.fileName.charAt(0).toUpperCase()}
    </span>
  )
}

/**
 * The top of the comparison (the owner's « Carte bleue », #1526): Capi's disc
 * stuck to the new source's, how many operations they share, and a column per
 * month compared. White on Capi's blue in both themes.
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
      className="overflow-hidden rounded-[1.5rem] px-5 pt-4 text-white max-[350px]:px-3.5"
      style={{
        background: `linear-gradient(180deg, ${from} 40%, ${to})`,
        boxShadow: `0 1.2rem 2rem -1.3rem ${from}`,
      }}
    >
      <StuckDiscs
        other={<SourceMark detail={detail} />}
        otherClassName="bg-white"
        sign={<LinkIcon strokeWidth={2.8} />}
        wide
        behind={from}
        onColor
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
              className="flex w-[52px] flex-col items-center gap-1 rounded-t-[14px] bg-white/18 pt-2 max-[350px]:w-[40px] sm:w-[84px]"
              style={{ height: COLUMN.foot + column.share * COLUMN.grows }}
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
