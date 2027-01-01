import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { CoinLogo } from '../CoinLogo'

/** A coin and how many, in a white card of them. */
export interface CoinLine {
  id: string
  symbol: string
  name: string
  detail: string
  amount?: string
}

/** The coins Capi read, or all those that are there. */
export function CoinCard({
  coins,
  children,
}: {
  coins: readonly CoinLine[]
  /** At the end of the card. */
  children?: ReactNode
}) {
  const theme = useTheme()
  return (
    <Card style={{ padding: 6 }}>
      {coins.map(({ id, symbol, name, detail, amount }) => (
        <View
          key={id}
          accessible
          accessibilityLabel={[name, detail, amount].filter(Boolean).join(', ')}
          style={{
            minHeight: 54,
            gap: 12,
            paddingVertical: 4,
            paddingHorizontal: 8,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <CoinLogo symbol={symbol} size={40} />
          <View style={{ flex: 1 }}>
            <T weight={600} numberOfLines={2}>
              {name}
            </T>
            <T size={15} color={theme.muted} tabular numberOfLines={1}>
              {detail}
            </T>
          </View>
          {amount && (
            <T weight={600} tabular>
              {amount}
            </T>
          )}
        </View>
      ))}
      {children}
    </Card>
  )
}
