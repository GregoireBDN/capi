import type { CSSProperties } from 'react'
import { cn } from '@capi/ui'
import { givenSheets, SHEET, SHEET_MARKS } from '@capi/shared/given-sheets'
import type { GivenSheet } from '@capi/shared/given-sheets'
import type { Added } from '#/components/filing'

/** Over that, smaller sheets: the bubble stays a message. */
const FEW = 3

/**
 * What the user gave Capi, as their message (#1676, the owner's « Dans la
 * conversation » and « Une ligne par fichier »): on the right, blue, a small
 * sheet in full colour and its name, a line each.
 */
export function FilePile({ files }: { files: readonly Added[] }) {
  const { sheets, others } = givenSheets(files)
  const few = files.length <= FEW
  return (
    <div className="bg-primary text-primary-foreground bubble-in ml-auto w-fit max-w-[82%] rounded-[22px] rounded-br-[6px] py-[12px] pr-[20px] pl-[14px] text-[17px] leading-tight font-semibold">
      <ul className={cn('grid', few ? 'gap-[10px]' : 'gap-[8px]')}>
        {sheets.map((sheet, at) => (
          <li key={sheet.given.key} className="flex items-center gap-[13px]">
            <Sheet
              {...sheet}
              className={cn('sheet-in', few ? 'w-[38px]' : 'w-[30px]')}
              style={{ '--nth': at } as CSSProperties}
            />
            <span data-secret className="line-clamp-2 min-w-0 wrap-anywhere">
              {sheet.name}
            </span>
          </li>
        ))}
      </ul>
      {others && <p className="mt-[10px] pl-[43px]">{others}</p>}
      <span className="sr-only">Donné à Capi</span>
    </div>
  )
}

const TONES: Record<GivenSheet<Added>['tone'], string> = {
  orange: 'text-poster-orange',
  pink: 'text-poster-pink',
  yellow: 'text-poster-yellow',
  green: 'text-poster-green',
  violet: 'text-poster-violet',
}

/** What it is, drawn: lines of text, a table, a photo. */
function Sheet({
  kind,
  tone,
  className,
  style,
}: Pick<GivenSheet<Added>, 'kind' | 'tone'> & {
  className: string
  style: CSSProperties
}) {
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
      className={cn('shrink-0 drop-shadow-sm', TONES[tone], className)}
      style={style}
    >
      <path d={SHEET.paper} fill="currentColor" />
      {kind === 'photo' ? (
        <>
          <circle {...SHEET.sun} className="fill-poster-yellow" />
          <path d={SHEET.hills} className="fill-white/90" />
        </>
      ) : (
        SHEET_MARKS[kind].map(({ strong, ...mark }) => (
          <rect
            key={`${mark.x} ${mark.y}`}
            {...mark}
            className={tone === 'yellow' ? 'fill-poster-ink' : 'fill-white'}
            opacity={strong ? 1 : SHEET.faded}
          />
        ))
      )}
      <path d={SHEET.fold} className="fill-white/90" />
    </svg>
  )
}
