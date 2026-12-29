import { monthWord } from '@capi/shared/calendar'
import type { CsvRows } from '@capi/shared/csv-rows'
import { cn, Spinner } from '@capi/ui'
import { Amount } from '#/components/transactions'

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

/** An export's operations, on a sheet that goes on under the edge. */
export function CsvSheet({ csv }: { csv?: CsvRows }) {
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
