import { formatWholeEuros } from '@capi/shared/money'
import type { WelcomeAccountKind } from '@capi/shared/welcome'
import { worthLines, worthParts, worthTotal } from '@capi/shared/welcome-worth'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { PALE, mix, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { Legend } from '#/ui/Legend'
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
  const { data: accounts } = useQuery(accountsQuery)
  /** One blue: as it is, pale, and gone deep. */
  const colors = {
    accounts: theme.primary,
    savings: mix(theme.primary, theme.background, PALE),
    investments: theme.primaryDeep,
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
              <>
                <SplitBar parts={parts} label="Ce que tu as" />
                <Legend items={parts} />
              </>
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
          <Card style={{ paddingVertical: 4, paddingHorizontal: 6 }}>
            {worthLines(accounts ?? []).map(({ kind, label, added, cents }) => (
              <PickRow
                key={kind}
                icon={ACCOUNT_ICONS[kind].icon}
                label={label}
                added={added}
                amount={cents === null ? undefined : formatWholeEuros(cents)}
                onPress={() => onKind(kind)}
              />
            ))}
          </Card>
        </View>
      </Rise>
      <Foot>
        <Key label="Continuer" onPress={onDone} />
      </Foot>
    </>
  )
}
