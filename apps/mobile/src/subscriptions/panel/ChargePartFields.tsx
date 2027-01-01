import { partSlices } from '@capi/shared/charge-part'
import type { ChargePart } from '@capi/shared/charge-part'
import { slicesLabel, WHOLE_BPS } from '@capi/shared/usual-share'
import { View } from 'react-native'
import { SliceBar } from '#/amount/SliceBar'
import { useTheme } from '#/lib/theme'
import { AmountBox } from '#/operations/AmountBox'
import { PartFigure } from '#/owed/PartFigure'
import { contactPart } from '#/owed/PersonDisc'
import { Card } from '#/ui/Card'
import { ChoiceTiles } from '#/ui/Choices'
import { T } from '#/ui/T'

/**
 * Someone's part of each charge of a subscription (#1879): a percentage
 * between − and +, or a fixed amount, over the bar of who pays what.
 */
export function ChargePartFields({
  name,
  chargeCents,
  each,
  part,
  onChange,
}: {
  name: string
  /** What a charge usually is. */
  chargeCents: number
  each: 'prélèvement' | 'versement'
  part: ChargePart
  onChange: (part: ChargePart) => void
}) {
  const theme = useTheme()
  const slices = partSlices(part, name, chargeCents)
  return (
    <>
      <ChoiceTiles<ChargePart['how']>
        value={part.how}
        onChange={(how) => onChange({ ...part, how })}
        options={[
          { value: 'percent', label: 'Pourcentage' },
          { value: 'amount', label: 'Montant' },
        ]}
      />
      <Card style={{ paddingHorizontal: 12, paddingVertical: 10 }}>
        {part.how === 'percent' ? (
          <PartFigure
            name={name}
            bps={part.bps}
            max={WHOLE_BPS}
            chargeCents={chargeCents}
            onChange={(bps) => onChange({ ...part, bps })}
          />
        ) : (
          <>
            <View
              style={{
                minHeight: 56,
                gap: 10,
                paddingLeft: 4,
                marginBottom: 6,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <T size={18} style={{ flex: 1 }}>
                Chaque {each}
              </T>
              <AmountBox
                label={`Part de ${name} de chaque ${each}`}
                value={part.amount}
                placeholder="0,00"
                onChange={(amount) => onChange({ ...part, amount })}
              />
            </View>
            {chargeCents > 0 && (
              <SliceBar
                slices={slices}
                color={theme.primary}
                oweColor={contactPart(theme)}
                label={slicesLabel(slices)}
              />
            )}
          </>
        )}
      </Card>
    </>
  )
}
