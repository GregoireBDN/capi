import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
import { formatSignedWholeEuros } from '@capi/shared/money'
import {
  balancesLine,
  STATEMENT_COLUMN_TINTS,
  statementBalances,
  statementColumns,
} from '@capi/shared/statement-preview'
import { formatShortPeriod } from '@capi/shared/statements'
import { cn } from '@capi/ui'
import type { AccountDto, ImportDetailDto } from '#/api'
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
import { PALE_CARD, paleBlue } from './pale-blue'

/** A column's height: a foot always seen, then its share. */
const COLUMN = { foot: 14, grows: 76 }

/** The account's bank on a white disc, its type's icon without a logo. */
function AccountDisc({
  bank,
  account,
}: {
  bank: string
  account?: AccountDto
}) {
  const logo = bankLogo(bank)
  const { icon: Icon } = ACCOUNT_TYPE_ICONS[account?.type ?? 'checking']
  return (
    <span
      aria-hidden
      className="grid size-[40px] shrink-0 place-items-center overflow-hidden rounded-full bg-white text-[#2f63e1] shadow-[0_1px_3px_#0f172a26]"
    >
      {logo ? (
        <img
          src={`/banks/${logo}.png`}
          alt=""
          className={logoFillsDisc(logo) ? 'size-full' : 'size-[28px]'}
        />
      ) : (
        <Icon className="size-[20px]" />
      )}
    </span>
  )
}

/** The figure as large as the columns beside it leave room for. */
function figureSize(length: number): string {
  if (length <= 6) return 'text-[68px] max-[350px]:text-[54px]'
  if (length <= 8) return 'text-[52px] max-[350px]:text-[42px]'
  return 'text-[42px] max-[350px]:text-[34px]'
}

/**
 * The top of a statement to confirm (the owner's « Carte bleue et piles »,
 * #1649): the account, what the operations to add come to, the balance
 * before and after them, and how full each week of the month is (each month
 * when there are several). One hue, Capi's blue, as on `ComparisonHero`.
 */
export function StatementHero({
  detail,
  account,
  netCents,
}: {
  detail: ImportDetailDto
  account?: AccountDto
  /** The rows that will be imported, added up. */
  netCents: number
}) {
  const figure = formatSignedWholeEuros(netCents)
  const balances = detail.preview && statementBalances(detail.preview, netCents)
  const period = formatShortPeriod(
    detail.periodStart,
    detail.periodEnd,
    String(new Date().getFullYear()),
  )
  return (
    <section
      aria-label="Résumé"
      title={detail.fileName}
      className="overflow-hidden rounded-[1.4rem] px-[18px] pt-[18px] max-[350px]:px-[14px]"
      style={{ background: PALE_CARD }}
    >
      <div className="flex items-center gap-2.5">
        <AccountDisc
          bank={
            detail.source === 'bank_connection'
              ? detail.fileName
              : (account?.institution ?? '')
          }
          account={account}
        />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-semibold">{detail.accountName}</p>
          <p className="text-muted-foreground text-xs">{period}</p>
        </div>
      </div>
      <div className="mt-1.5 flex items-end justify-between gap-3">
        <div className="min-w-0 pb-4 whitespace-nowrap">
          <p
            className={cn(
              'font-figure leading-none',
              figureSize(figure.length),
            )}
          >
            {figure}
          </p>
          {balances && (
            <p className="text-muted-foreground text-sm tabular-nums">
              {balancesLine(balances)}
            </p>
          )}
        </div>
        <Columns shares={statementColumns(detail.preview?.rows ?? [])} />
      </div>
    </section>
  )
}

function Columns({ shares }: { shares: number[] }) {
  return (
    <div
      aria-hidden
      className="flex shrink-0 items-end gap-1.5 max-[350px]:gap-1 sm:gap-2"
    >
      {shares.map((share, index) => (
        <span
          key={index}
          className="w-[20px] rounded-t-[8px] max-[350px]:w-[13px] sm:w-[28px]"
          style={{
            height: COLUMN.foot + share * COLUMN.grows,
            background: paleBlue(
              STATEMENT_COLUMN_TINTS.least +
                share * STATEMENT_COLUMN_TINTS.grows,
            ),
          }}
        />
      ))}
    </div>
  )
}
