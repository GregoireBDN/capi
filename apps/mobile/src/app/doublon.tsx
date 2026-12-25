import type { ConflictAction } from '@capi/shared/import-preview'
import { formatShortDay } from '@capi/shared/statements'
import { Redirect, router } from 'expo-router'
import { Check, CopyCheck, CopyPlus, Landmark } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { duplicateAsked } from '#/statements/ask-duplicate'
import { Amount } from '#/ui/Amount'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * One of the two operations compared: where it is and its day, its amount,
 * then its label in full (two lines at most).
 */
function Side({
  icon,
  color,
  where,
  label,
  cents,
}: {
  icon: LucideIcon
  color: string
  where: string
  label: string
  cents: number
}) {
  const theme = useTheme()
  return (
    <View
      accessible
      style={{
        gap: 13,
        paddingVertical: 11,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={icon} color={color} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T
            size={16.5}
            color={theme.muted}
            tabular
            numberOfLines={1}
            style={{ flex: 1 }}
          >
            {where}
          </T>
          <Amount cents={cents} />
        </View>
        <T weight={500} numberOfLines={2}>
          {label}
        </T>
      </View>
    </View>
  )
}

/**
 * « La même opération ? »: a probable duplicate of a statement's preview
 * (`askDuplicate`), the bank's line over the stored one, and the two
 * answers. Nothing is written: the choice goes with « Valider ».
 */
export default function SameOperation() {
  const theme = useTheme()
  const [asked] = useState(duplicateAsked)
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  const { row, fromBank, year } = asked
  const answer = (action: ConflictAction) => {
    router.back()
    asked.onAnswer(action)
  }
  return (
    <Sheet>
      <View style={{ flex: 1, padding: 18, paddingTop: 30, gap: 16 }}>
        <T size={22} weight={600} accessibilityRole="header">
          La même opération ?
        </T>
        <Card style={{ paddingVertical: 4 }}>
          <Side
            icon={Landmark}
            color={theme.chart1}
            where={`${fromBank ? 'Banque' : 'Relevé'} · ${formatShortDay(row.bookingDate, year)}`}
            label={row.rawLabel}
            cents={row.amountCents}
          />
          {row.existing && (
            <Side
              icon={Check}
              color={theme.good}
              where={`Dans Capi · ${formatShortDay(row.existing.bookingDate, year)}`}
              label={row.existing.rawLabel}
              cents={row.existing.amountCents}
            />
          )}
        </Card>
        <View style={{ gap: 10 }}>
          <Button
            icon={CopyCheck}
            label="C’est la même"
            onPress={() => answer('skip')}
          />
          <Button
            kind="quiet"
            icon={CopyPlus}
            label="Garder les deux"
            onPress={() => answer('import')}
          />
        </View>
      </View>
    </Sheet>
  )
}
