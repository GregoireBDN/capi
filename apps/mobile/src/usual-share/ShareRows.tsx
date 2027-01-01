import { splitText } from '@capi/shared/usual-share'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { contactPart } from '#/owed/PersonDisc'
import { Card } from '#/ui/Card'
import { Row } from '#/ui/Row'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'

export interface ShareRow {
  id: string
  icon: ReactNode
  name: string
  ownBps: number
  parts: readonly { bps: number }[]
  onOpen: () => void
}

/** What is shared, a row each: its split as a small bar, then « 60-40 ». */
export function ShareRows({ rows }: { rows: readonly ShareRow[] }) {
  const theme = useTheme()
  const theirs = contactPart(theme)
  return (
    <Card style={{ paddingVertical: 6 }}>
      {rows.map(({ id, icon, name, ownBps, parts, onOpen }) => (
        <Row
          key={id}
          slim
          leading={icon}
          title={name}
          amount={
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <View style={{ width: 60 }}>
                <SplitBar
                  height={10}
                  parts={[
                    { key: 'mine', value: ownBps, color: theme.primary },
                    ...parts.map(({ bps }, index) => ({
                      key: `${index}`,
                      value: bps,
                      color: theirs,
                    })),
                  ]}
                />
              </View>
              <T
                size={17}
                weight={600}
                tabular
                maxFontSizeMultiplier={TIGHT_TEXT}
              >
                {splitText(ownBps, parts)}
              </T>
            </View>
          }
          onPress={() => {
            haptic.open()
            onOpen()
          }}
        />
      ))}
    </Card>
  )
}
