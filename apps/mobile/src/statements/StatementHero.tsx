import { formatSignedWholeEuros } from '@capi/shared/money'
import { COMPARISON_TINTS } from '@capi/shared/source-comparison'
import {
  balancesLine,
  STATEMENT_COLUMN_TINTS,
  statementBalances,
  statementColumns,
} from '@capi/shared/statement-preview'
import { formatShortPeriod } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { useWindowDimensions, View } from 'react-native'
import type { ImportDetailDto } from '#/api/types.gen'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { BankDisc } from '#/ui/BankDisc'
import { T, TIGHT_TEXT } from '#/ui/T'

/** A column's height: a foot always seen, then its share. */
const COLUMN = { foot: 14, grows: 76 }
/** A phone this narrow gets a smaller figure and thinner columns. */
const NARROW = 360

/** The account's bank, its type's icon without a logo. */
function AccountDisc({ detail }: { detail: ImportDetailDto }) {
  const account = useQuery(accountsQuery).data?.find(
    ({ id }) => id === detail.accountId,
  )
  return (
    <BankDisc
      name={
        detail.source === 'bank_connection'
          ? detail.fileName
          : (account?.institution ?? '')
      }
      icon={ACCOUNT_ICONS[account?.type ?? 'checking'].icon}
    />
  )
}

/** The account of a statement and its days, on its blue card. */
export function AccountHead({
  detail,
  year,
}: {
  detail: ImportDetailDto
  year: string
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        flexGrow: 1,
        flexShrink: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <AccountDisc detail={detail} />
      <View style={{ flex: 1 }}>
        <T weight={600} numberOfLines={1}>
          {detail.accountName}
        </T>
        <T size={15.5} color={theme.muted} numberOfLines={1}>
          {formatShortPeriod(detail.periodStart, detail.periodEnd, year)}
        </T>
      </View>
    </View>
  )
}

/** The figure as large as the columns beside it leave room for. */
function figureSize(length: number, narrow: boolean): number {
  if (length <= 6) return narrow ? 54 : 68
  if (length <= 8) return narrow ? 42 : 52
  return narrow ? 34 : 42
}

/** How full each week of the month is, or each month: no figure, no name. */
function Columns({ shares }: { shares: number[] }) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: narrow ? 6 : 8,
      }}
    >
      {shares.map((share, index) => (
        <View
          key={index}
          style={{
            width: narrow ? 13 : 20,
            height: COLUMN.foot + share * COLUMN.grows,
            borderTopLeftRadius: 8,
            borderTopRightRadius: 8,
            backgroundColor: mix(
              theme.primary,
              theme.card,
              (STATEMENT_COLUMN_TINTS.least +
                share * STATEMENT_COLUMN_TINTS.grows) /
                100,
            ),
          }}
        />
      ))}
    </View>
  )
}

/**
 * The top of a statement to confirm (the owner's « Carte bleue et piles »,
 * #1649), the web's own: the account, what the operations to add come to,
 * the balance before and after them, and how full each week of the month is
 * (each month when there are several). One hue, Capi's blue.
 */
export function StatementHero({
  detail,
  netCents,
  year,
}: {
  detail: ImportDetailDto
  /** The rows that will be imported, added up. */
  netCents: number
  year: string
}) {
  const theme = useTheme()
  const narrow = useWindowDimensions().width < NARROW
  const figure = formatSignedWholeEuros(netCents)
  const balances = detail.preview && statementBalances(detail.preview, netCents)
  return (
    <View
      style={{
        borderRadius: 30,
        overflow: 'hidden',
        paddingTop: 18,
        paddingHorizontal: narrow ? 14 : 18,
        backgroundColor: mix(
          theme.primary,
          theme.card,
          COMPARISON_TINTS.card / 100,
        ),
      }}
    >
      <AccountHead detail={detail} year={year} />
      <View
        style={{
          marginTop: 8,
          gap: 12,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
        }}
      >
        <View accessible style={{ flexShrink: 1, paddingBottom: 16 }}>
          <T
            size={figureSize(figure.length, narrow)}
            weight="figure"
            numberOfLines={1}
            adjustsFontSizeToFit
            allowFontScaling={false}
          >
            {figure}
          </T>
          {balances && (
            <T
              size={narrow ? 15.5 : 17}
              color={theme.muted}
              tabular
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {balancesLine(balances)}
            </T>
          )}
        </View>
        <Columns shares={statementColumns(detail.preview?.rows ?? [])} />
      </View>
    </View>
  )
}
