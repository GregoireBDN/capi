import { formatWholeEuros } from '@capi/shared/money'
import { View } from 'react-native'
import type { PayslipYearDto } from '#/api/types.gen'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/** The year's gross and net taxable, one line each in a white card (#2007). */
export function YearTotals({ data }: { data: PayslipYearDto }) {
  if (data.payslips.length === 0) return null
  const { grossCents, netTaxableCents } = data.totals
  const lines = [
    { name: `Brut ${data.year}`, cents: grossCents },
    { name: 'Net imposable', cents: netTaxableCents },
  ]
  return (
    <Card style={{ paddingHorizontal: 18, paddingVertical: 16, gap: 14 }}>
      {lines.map(({ name, cents }) => (
        <View
          key={name}
          accessible
          style={{
            gap: 12,
            flexDirection: 'row',
            justifyContent: 'space-between',
          }}
        >
          <T size={17} numberOfLines={1} style={{ flexShrink: 1 }}>
            {name}
          </T>
          <T size={17} weight={700} tabular numberOfLines={1}>
            {formatWholeEuros(cents)}
          </T>
        </View>
      ))}
    </Card>
  )
}
