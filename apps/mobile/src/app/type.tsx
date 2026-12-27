import { KIND_LABELS, TRANSACTION_KINDS } from '@capi/shared/transaction-labels'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { Redirect, router } from 'expo-router'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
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

const LOOKS: Record<TransactionKind, { icon: LucideIcon; tone: Tone }> = {
  expense: { icon: ArrowUpRight, tone: 'expense' },
  income: { icon: ArrowDownLeft, tone: 'income' },
  transfer: { icon: ArrowLeftRight, tone: 'muted' },
}

/**
 * « Type »: Dépense, Revenu or Virement interne for the operations ticked in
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
      <View style={{ flex: 1, padding: 18, paddingTop: 30, gap: 16 }}>
        <View style={{ gap: 2, paddingHorizontal: 5 }}>
          <T size={22} weight={600} accessibilityRole="header">
            Type
          </T>
          <T size={16.5} color={theme.muted} numberOfLines={1}>
            {asked.name}
          </T>
        </View>
        <Card style={{ paddingVertical: 4 }}>
          {TRANSACTION_KINDS.map((kind) => (
            <Press
              key={kind}
              sink={0.98}
              accessibilityLabel={KIND_LABELS[kind]}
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
              <Disc icon={LOOKS[kind].icon} color={theme[LOOKS[kind].tone]} />
              <T weight={500} style={{ flex: 1 }}>
                {KIND_LABELS[kind]}
              </T>
            </Press>
          ))}
        </Card>
      </View>
    </Sheet>
  )
}
