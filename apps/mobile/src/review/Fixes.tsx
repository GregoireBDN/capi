import {
  Check,
  EqualApproximately,
  FileUp,
  Repeat,
  Scale,
  Tag,
  TrendingUp,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { fixLabel } from '@capi/shared/month-review'
import type { Fix, FixKey } from '@capi/shared/month-review'
import type { MonthCloseDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { CountBadge } from '#/ui/CountBadge'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { openFix, openPage, openReviewQueue } from './open'

export const FIX_ICONS: Record<FixKey, LucideIcon> = {
  imports: FileUp,
  review_queue: Tag,
  recurring: Repeat,
  investments: TrendingUp,
  integrity: Scale,
}

/**
 * « À régler »: a card per step left before the close, its count at the end.
 * A step with nothing to read first goes straight to where it is fixed, the
 * others open their half panel. « Tout est en ordre » once none is left.
 */
export function Fixes({
  review,
  fixes,
}: {
  review: MonthCloseDto
  fixes: readonly Fix[]
}) {
  const theme = useTheme()
  const open = (fix: Fix) => {
    if (fix.link === 'review') openReviewQueue(review.month)
    else if (fix.link === 'subscriptions') openPage('/subscriptions')
    else openFix(review.month, fix.key)
  }
  return (
    <View style={{ gap: 11 }}>
      {fixes.length === 0 ? (
        <Row
          card
          leading={<Disc icon={Check} color={theme.good} solid size={40} />}
          title="Tout est en ordre"
        />
      ) : (
        <>
          <SectionTitle>À régler</SectionTitle>
          {fixes.map((fix) => (
            <View key={fix.key} accessibilityLabel={fixLabel(fix)}>
              <Row
                card
                leading={
                  <Disc
                    icon={FIX_ICONS[fix.key]}
                    color={theme.over}
                    size={40}
                  />
                }
                title={fix.short}
                trailing={<CountBadge value={fix.count ?? 0} />}
                onPress={() => open(fix)}
              />
            </View>
          ))}
        </>
      )}
      <Estimated review={review} />
    </View>
  )
}

/**
 * The investments whose month end is estimated (#939): no statement came,
 * so no step waits for one. One account opens its page.
 */
function Estimated({ review }: { review: MonthCloseDto }) {
  const theme = useTheme()
  const { estimated } = review.investments
  if (estimated.length === 0) return null
  const [only] = estimated
  return (
    <Row
      card
      leading={<Disc icon={EqualApproximately} color={theme.muted} size={40} />}
      title={estimated.length === 1 ? 'Valeur estimée' : 'Valeurs estimées'}
      subtitle={estimated.map((account) => account.name).join(', ')}
      wrapSubtitle
      onPress={
        estimated.length === 1
          ? () => openPage(`/accounts/${only.id}`)
          : undefined
      }
    />
  )
}
