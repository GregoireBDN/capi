import { pickAccounts } from '@capi/shared/dashboard'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { investmentsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardWidgetDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { AccountRow } from './AccountRow'
import { openEditor, openPage } from './open'
import { Loading, Quiet } from './Quiet'

/**
 * « Placements »: the value of the investment accounts, their gain over what
 * was invested (the investment summary's rules), a card each.
 */
export function InvestmentsSection({ widget }: { widget: DashboardWidgetDto }) {
  const theme = useTheme()
  const { data } = useQuery(investmentsQuery)
  const accounts = data ? pickAccounts(data.accounts, widget.accountIds) : []
  const gains = accounts.flatMap(({ gainCents }) => gainCents ?? [])
  const gain = gains.reduce((sum, cents) => sum + cents, 0)
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle onOpen={() => openPage('/accounts')}>
        Placements
      </SectionTitle>
      {!data && <Loading />}
      {data &&
        accounts.length === 0 &&
        (widget.accountIds === null || data.accounts.length === 0 ? (
          <Quiet>Aucun placement</Quiet>
        ) : (
          <Quiet onChoose={() => openEditor(widget.type)}>Aucun compte</Quiet>
        ))}
      {accounts.length > 0 && (
        <>
          <BigFigure
            size="card"
            name="Placements"
            value={formatWholeEuros(
              accounts.reduce(
                (sum, { valueCents }) => sum + (valueCents ?? 0),
                0,
              ),
            )}
            aside={
              gains.length > 0 && (
                <T
                  weight={600}
                  tabular
                  color={gain >= 0 ? theme.good : theme.bad}
                >
                  {formatSignedWholeEuros(gain)}
                </T>
              )
            }
          />
          <View style={{ gap: 11, marginTop: 6 }}>
            {accounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                cents={account.valueCents}
                stale={account.stale}
              />
            ))}
          </View>
        </>
      )}
    </View>
  )
}
