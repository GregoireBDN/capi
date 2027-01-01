import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind, WelcomeStep } from '@capi/shared/welcome'
import {
  withCoinsWorth,
  worthFamily,
  worthGroups,
  worthHeld,
  worthParts,
  worthTotal,
} from '@capi/shared/welcome-worth'
import type { WorthFamily } from '@capi/shared/welcome-worth'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { portfolioQuery } from '#/crypto/queries'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery, useAccountTypeClosed, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { SplitBar } from '#/ui/SplitBar'
import { T } from '#/ui/T'
import type { NamedAccount } from './NameStep'
import { Key, PickRow, Title } from './parts'
import { KeyPair, Rise } from './Stage'

type Colors = Record<WorthFamily, string>

/**
 * « Tu as » (#1910, the owner's « Le total qui grandit » and « Huit lignes
 * fines », 2027-01-01), the one screen every account is added from: the
 * total, the accounts already there, each renamed with a touch, then a line
 * a kind of what was kept just before, to add one, as many as one has.
 */
export function WorthStep({
  onKind,
  onName,
}: {
  onKind: (kind: WelcomeAccountKind) => void
  /** An account already there, touched to change its name. */
  onName: (account: NamedAccount) => void
}) {
  const theme = useTheme()
  const { data = [] } = useQuery(accountsQuery)
  const coins = useQuery({
    ...portfolioQuery,
    enabled: data.some(({ type }) => type === 'crypto'),
  })
  const held = withCoinsWorth(worthHeld(data), coins.data?.accounts)
  /** One blue: as it is, and gone deep. */
  const colors: Colors = { liquid: theme.primary, invested: theme.primaryDeep }
  const groups = worthGroups(useModules(), useAccountTypeClosed())
  return (
    <>
      {held.length === 0 ? (
        <Rise at={0}>
          <Title small title="Ajoute tes comptes" />
        </Rise>
      ) : (
        <Held accounts={held} colors={colors} onName={onName} />
      )}
      <Rise at={2}>
        <View style={{ gap: 8 }}>
          {held.length > 0 && (
            <T
              weight={600}
              accessibilityRole="header"
              style={{ marginLeft: 6 }}
            >
              Tu as aussi ?
            </T>
          )}
          {groups.map(({ key, label: family, lines }) => (
            <View key={key} accessibilityLabel={family} style={{ gap: 5 }}>
              {groups.length > 1 && (
                <FamilyName color={colors[key]}>{family}</FamilyName>
              )}
              <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>
                {lines.map(({ kind, label, soon }) => (
                  <PickRow
                    key={kind}
                    icon={ACCOUNT_ICONS[kind].icon}
                    color={colors[key]}
                    label={label}
                    solid={!soon}
                    soon={soon}
                    onPress={() => onKind(kind)}
                  />
                ))}
              </Card>
            </View>
          ))}
        </View>
      </Rise>
    </>
  )
}

/** Its keys, under the list as it grows (`Screen`'s foot). */
export function WorthKeys({ onGo }: { onGo: (step: WelcomeStep) => void }) {
  return (
    <KeyPair
      back={<Key quiet label="Retour" onPress={() => onGo('needs')} />}
      on={<Key label="Continuer" onPress={() => onGo('assistant')} />}
    />
  )
}

/** The total, its bar, and the accounts it adds up. */
function Held({
  accounts,
  colors,
  onName,
}: {
  accounts: readonly AccountDto[]
  colors: Colors
  onName: (account: NamedAccount) => void
}) {
  const parts = worthParts(accounts).map((part) => ({
    ...part,
    color: colors[part.key],
  }))
  return (
    <>
      <Rise at={0}>
        <BigFigure label="Tu as" value={formatWholeEuros(worthTotal(accounts))}>
          {parts.length > 0 && <SplitBar parts={parts} label="Ce que tu as" />}
        </BigFigure>
      </Rise>
      <Rise at={1}>
        <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>
          {accounts.map((account) => (
            <PickRow
              key={account.id}
              icon={ACCOUNT_ICONS[account.type].icon}
              color={colors[worthFamily(account.type)]}
              label={account.name}
              solid
              renames
              amount={
                account.balanceCents === null
                  ? undefined
                  : formatWholeEuros(account.balanceCents)
              }
              onPress={() => onName(account)}
            />
          ))}
        </Card>
      </Rise>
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
