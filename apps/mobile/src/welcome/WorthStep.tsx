import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import {
  withCoinsWorth,
  worthGroups,
  worthParts,
  worthTotal,
} from '@capi/shared/welcome-worth'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { portfolioQuery } from '#/crypto/queries'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery, useAccountTypeClosed } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import { Key, PickRow, Title } from './parts'
import { Foot, Rise } from './Stage'

/**
 * « Tu as » (#1910, the owner's « Le total qui grandit », 2027-01-01): what
 * the accounts add up to, then every other kind, one a line (« Huit lignes
 * fines »). Touching one adds an account of that kind, and comes back here:
 * the figure and its bar have grown, and the line says what it holds.
 */
export function WorthStep({
  onKind,
  onDone,
}: {
  onKind: (kind: WelcomeAccountKind) => void
  onDone: () => void
}) {
  const theme = useTheme()
  const { data } = useQuery(accountsQuery)
  const coins = useQuery({
    ...portfolioQuery,
    enabled: !!data?.some(({ type }) => type === 'crypto'),
  })
  const accounts = data && withCoinsWorth(data, coins.data?.accounts)
  const isClosed = useAccountTypeClosed()
  /** One blue: as it is, and gone deep. */
  const colors = {
    liquid: theme.primary,
    invested: theme.primaryDeep,
  }
  const parts = worthParts(accounts ?? []).map((part) => ({
    ...part,
    color: colors[part.key],
  }))
  return (
    <>
      <Rise at={0}>
        {accounts ? (
          <BigFigure
            label="Tu as"
            value={formatWholeEuros(worthTotal(accounts))}
          >
            {parts.length > 0 && (
              <SplitBar parts={parts} label="Ce que tu as" />
            )}
          </BigFigure>
        ) : (
          <Title title="Tu as" />
        )}
      </Rise>
      <Rise at={1}>
        <View style={{ gap: 8 }}>
          <T weight={600} accessibilityRole="header" style={{ marginLeft: 6 }}>
            Tu as aussi ?
          </T>
          {worthGroups(accounts ?? [], isClosed).map(
            ({ key, label: family, lines }) => (
              <View key={key} accessibilityLabel={family} style={{ gap: 5 }}>
                <FamilyName color={colors[key]}>{family}</FamilyName>
                <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>
                  {lines.map(({ kind, label, added, cents, soon }) => (
                    <PickRow
                      key={kind}
                      icon={ACCOUNT_ICONS[kind].icon}
                      color={colors[key]}
                      label={label}
                      added={added}
                      soon={soon}
                      amount={
                        cents === null ? undefined : formatWholeEuros(cents)
                      }
                      onPress={() => onKind(kind)}
                    />
                  ))}
                </Card>
              </View>
            ),
          )}
        </View>
      </Rise>
      <Foot>
        <Key label="Continuer" onPress={onDone} />
      </Foot>
    </>
  )
}

/** A family's name, its dot the colour it has in the bar. */
function FamilyName({ color, children }: { color: string; children: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginLeft: 6,
      }}
    >
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 5,
          backgroundColor: color,
        }}
      />
      <T size={15.5} weight={500} color={theme.muted}>
        {children}
      </T>
    </View>
  )
}
