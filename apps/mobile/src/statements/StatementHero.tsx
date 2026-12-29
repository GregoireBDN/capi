import { bankLogo, logoFillsDisc } from '@capi/shared/bank-logos'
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
import { BANK_LOGOS } from '#/lib/bank-logos'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { mix, useTheme } from '#/lib/theme'
import { colors } from '#/lib/tokens'
import { Image } from '#/ui/covered'
import { T, TIGHT_TEXT } from '#/ui/T'

/** A column's height: a foot always seen, then its share. */
const COLUMN = { foot: 14, grows: 76 }
const DISC = 40
/** A phone this narrow gets a smaller figure and thinner columns. */
const NARROW = 360

/** The account's bank on a white disc, its type's icon without a logo. */
function AccountDisc({ detail }: { detail: ImportDetailDto }) {
  const theme = useTheme()
  const account = useQuery(accountsQuery).data?.find(
    ({ id }) => id === detail.accountId,
  )
  const logo = bankLogo(
    detail.source === 'bank_connection'
      ? detail.fileName
      : (account?.institution ?? ''),
  )
  const { icon: Icon } = ACCOUNT_ICONS[account?.type ?? 'checking']
  const size = logo && logoFillsDisc(logo) ? DISC : 28
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        // White in both themes: the banks' logos are made for it.
        backgroundColor: '#ffffff',
        boxShadow: theme.shadow,
      }}
    >
      {logo ? (
        <Image
          source={BANK_LOGOS[logo]}
          style={{ width: size, height: size }}
        />
      ) : (
        <Icon size={20} color={colors.light.primary} />
      )}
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
  const period = formatShortPeriod(detail.periodStart, detail.periodEnd, year)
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
      <View
        accessible
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <AccountDisc detail={detail} />
        <View style={{ flex: 1 }}>
          <T weight={600} numberOfLines={1}>
            {detail.accountName}
          </T>
          <T size={15.5} color={theme.muted} numberOfLines={1}>
            {period}
          </T>
        </View>
      </View>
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
