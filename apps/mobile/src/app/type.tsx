import { kindChoices, kindLabelOf } from '@capi/shared/refunds'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { Redirect, router } from 'expo-router'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Undo2,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { kindAsked } from '#/operations/ask-kind'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { PANEL_ROOM, PanelTop } from '#/ui/PanelTop'

const LOOKS: Record<TransactionKind, { icon: LucideIcon; tone: Tone }> = {
  expense: { icon: ArrowUpRight, tone: 'expense' },
  income: { icon: ArrowDownLeft, tone: 'income' },
  transfer: { icon: ArrowLeftRight, tone: 'muted' },
}

/**
 * « Type »: Dépense (Remboursement for money in), Revenu or Virement
 * interne for the operations ticked in
 * Opérations (`askKind`, #1510), which have no category: a category gives
 * its own kind (#368). One row each; a tap applies it and closes.
 */
export default function Kind() {
  const theme = useTheme()
  const [asked] = useState(kindAsked)
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  return (
    <Sheet>
      <View style={{ ...PANEL_ROOM, flex: 1 }}>
        <PanelTop title="Type" about={asked.name} />
        <Card style={{ paddingVertical: 4 }}>
          {kindChoices(asked.moneyIn).map(({ kind, refund }) => (
            <Press
              key={kind}
              sink={0.98}
              accessibilityLabel={kindLabelOf(kind, refund)}
              onPress={() => {
                router.back()
                asked.onPick(kind)
              }}
              style={{
                minHeight: 64,
                gap: 13,
                paddingVertical: 10,
                paddingHorizontal: 14,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <Disc
                icon={refund ? Undo2 : LOOKS[kind].icon}
                color={refund ? theme.chart3 : theme[LOOKS[kind].tone]}
              />
              <T weight={500} style={{ flex: 1 }}>
                {kindLabelOf(kind, refund)}
              </T>
            </Press>
          ))}
        </Card>
      </View>
    </Sheet>
  )
}
