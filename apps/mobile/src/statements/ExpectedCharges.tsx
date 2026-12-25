import type { ExpectedDecision } from '@capi/shared/import-preview'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/statements'
import { Ban, Clock, Trash2 } from 'lucide-react-native'
import { View } from 'react-native'
import type { ImportPreviewDto, ManualExpenseMatchDto } from '#/api/types.gen'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { ReplacedCharge } from './PreviewLines'

/**
 * The subscriptions' charges Capi created ahead (#661, « Prévu ») against
 * the file: the ones it should have and does not (« résilié ? »: cancel
 * the subscription, keep the charge for later, or delete it), then the ones
 * its rows replace. Nothing changes before « Valider ».
 */
export function ExpectedCharges({
  preview,
  decisions,
  year,
  onDecide,
}: {
  preview: ImportPreviewDto
  decisions: Record<string, ExpectedDecision | undefined>
  year: string
  onDecide: (transactionId: string, action: ExpectedDecision) => void
}) {
  const matched = preview.rows.filter((row) => row.manualMatch?.expected)
  const missing = preview.missingExpected
  if (matched.length === 0 && missing.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Prélèvements prévus</SectionTitle>
      {missing.map((charge) => (
        <MissingCharge
          key={charge.id}
          charge={charge}
          year={year}
          value={decisions[charge.id] ?? 'keep'}
          onChange={(action) => onDecide(charge.id, action)}
        />
      ))}
      {matched.length > 0 && (
        <Card style={{ paddingVertical: 4 }}>
          {matched.map((row) => (
            <ReplacedCharge key={row.lineNumber} row={row} />
          ))}
        </Card>
      )}
    </View>
  )
}

/** A charge the file covers without it: « résilié ? » and three answers. */
function MissingCharge({
  charge,
  year,
  value,
  onChange,
}: {
  charge: ManualExpenseMatchDto
  year: string
  value: ExpectedDecision
  onChange: (action: ExpectedDecision) => void
}) {
  const theme = useTheme()
  const { name, on } = charge.expected!
  return (
    <Card
      style={{
        padding: 12,
        gap: 10,
        backgroundColor: mix(theme.warning, theme.card, 0.1),
      }}
    >
      <View
        accessible
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 4,
        }}
      >
        <View style={{ flex: 1 }}>
          <T weight={600} numberOfLines={1}>
            {name}
          </T>
          <T size={15.5} color={theme.muted}>
            Pas prélevé le {formatShortDay(on, year)} : résilié ?
          </T>
        </View>
        <T weight={600} tabular>
          {formatCents(-charge.amountCents)}
        </T>
      </View>
      <ChoiceTiles
        options={[
          {
            value: 'end',
            label: 'Résilier',
            icon: Ban,
            color: theme.destructive,
          },
          { value: 'keep', label: 'Plus tard', icon: Clock },
          {
            value: 'delete',
            label: 'Supprimer',
            icon: Trash2,
            color: theme.muted,
          },
        ]}
        value={value}
        onChange={onChange}
      />
    </Card>
  )
}
