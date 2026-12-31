import type { Sharing } from '@capi/shared/category-sharing'
import { partsOf } from '@capi/shared/shares'
import { amountSlices, slicesLabel } from '@capi/shared/usual-share'
import { User } from 'lucide-react-native'
import { View } from 'react-native'
import { SliceBar } from '#/amount/SliceBar'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SwitchRow } from '#/ui/SettingRow'
import { contactPart } from './PersonDisc'

/**
 * An expense its category shares by itself (#1879): who pays what as a bar,
 * then « Juste pour moi », which leaves it out.
 */
export function CategorySharingCard({
  totalCents,
  sharing,
  onMine,
}: {
  /** The expense, positive. */
  totalCents: number
  sharing: Sharing
  onMine: (mine: boolean) => void
}) {
  const theme = useTheme()
  const { share } = sharing
  const parts = partsOf(share, totalCents)
  const slices = amountSlices(
    totalCents,
    share.people.map((person, index) => ({
      name: person.name,
      amountCents: parts[index] ?? 0,
    })),
  )
  return (
    <Card style={{ paddingTop: 12, paddingBottom: 4 }}>
      <View style={{ paddingHorizontal: 12 }}>
        <SliceBar
          slices={slices}
          color={theme.primary}
          oweColor={contactPart(theme)}
          label={slicesLabel(slices)}
        />
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 4 }}>
        <SwitchRow
          icon={User}
          color={theme.primary}
          label="Juste pour moi"
          value={sharing.by === 'mine'}
          onChange={onMine}
        />
      </View>
    </Card>
  )
}
