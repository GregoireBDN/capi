import {
  Pencil,
  PencilLine,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native'
import { View } from 'react-native'
import { formatCents } from '@capi/shared/money'
import {
  formatAmountPerPeriod,
  formatPrepaid,
  formatPriceChange,
} from '@capi/shared/recurring'
import { dueText } from '@capi/shared/recurring-page'
import type { RecurringItemDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { bandFill } from '../BandCard'
import { Mark } from '../Mark'

const WHITE = '#ffffff'

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/**
 * The editor's card (#1253), filled with the section's colour like that
 * section's band on the page: the mark in a white disc, the name, the
 * account, the amount (a tap types it unless its payment sets it), a price
 * change, a prepaid payment, a share, the next date and the yearly cost. It
 * follows the draft before it is saved.
 */
export function Hero({
  item,
  name,
  color,
  today,
  onAmount,
  onIcon,
}: {
  /** The item as the draft would make it (`previewItem`). */
  item: RecurringItemDto
  name: string
  color: string
  today: string
  /** Null for a plan paid upfront: its payment is its price. */
  onAmount: (() => void) | null
  /** The pencil on the mark (#1260): its logo, icon or initial. */
  onIcon: () => void
}) {
  const [amount, unit] = formatAmountPerPeriod(item).split(' / ')
  const price = formatPriceChange(item, today)
  const prepaid = formatPrepaid(item)
  const Trend = (item.priceChangeCents ?? 0) > 0 ? TrendingUp : TrendingDown
  const figure = (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 7 }}>
      <T
        size={40}
        weight="figure"
        color={WHITE}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flexShrink: 1 }}
      >
        {`${item.direction === 'credit' ? '+' : ''}${amount}`}
      </T>
      <T
        size={18}
        weight={500}
        color={WHITE}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {`/ ${unit}`}
      </T>
    </View>
  )
  return (
    <View
      style={{
        borderRadius: 30,
        padding: 18,
        gap: 14,
        backgroundColor: bandFill(color),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
        <Press
          sink={0.94}
          accessibilityLabel="Changer l’icône"
          onPress={() => {
            haptic.open()
            onIcon()
          }}
        >
          <Mark
            item={{ name, icon: item.icon }}
            color={color}
            size={46}
            onFill
          />
          <View
            style={{
              position: 'absolute',
              right: -5,
              bottom: -5,
              width: 22,
              height: 22,
              borderRadius: 11,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: WHITE,
              boxShadow: '0 1px 3px #00000040',
            }}
          >
            <Pencil size={12} color={bandFill(color)} />
          </View>
        </Press>
        <View style={{ flex: 1 }}>
          <T size={21} weight={600} color={WHITE} numberOfLines={1}>
            {name}
          </T>
          <T size={16} color="#ffffffd9" numberOfLines={1}>
            {item.accountName}
          </T>
        </View>
      </View>
      <View style={{ gap: 8 }}>
        {onAmount ? (
          <Press
            sink={0.98}
            accessibilityLabel={`Montant : ${amount} / ${unit}`}
            onPress={() => {
              haptic.open()
              onAmount()
            }}
            style={{
              minHeight: 48,
              gap: 10,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            {figure}
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#ffffff33',
              }}
            >
              <PencilLine size={16} color={WHITE} />
            </View>
          </Press>
        ) : (
          <View style={{ minHeight: 48, justifyContent: 'center' }}>
            {figure}
          </View>
        )}
        {prepaid && (
          <T size={16} color={WHITE}>
            {capital(prepaid)}
          </T>
        )}
        {item.share && (
          <T size={16} color={WHITE}>
            {`Avec ${item.share.contactName} · votre part ${formatCents(item.ownMonthlyEquivalentCents)} / mois`}
          </T>
        )}
        {price && (
          <View
            style={{
              alignSelf: 'flex-start',
              borderRadius: 99,
              paddingHorizontal: 11,
              paddingVertical: 5,
              gap: 6,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#ffffff33',
            }}
          >
            <Trend size={16} color={WHITE} />
            <T size={15} weight={500} color={WHITE}>
              {price}
            </T>
          </View>
        )}
      </View>
      <View
        style={{
          columnGap: 12,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        <T size={16.5} weight={500} color={WHITE} tabular>
          {dueText(item, today)}
        </T>
        <T size={16.5} weight={500} color={WHITE} tabular>
          {`${formatCents(item.yearlyCostCents)} par an`}
        </T>
      </View>
    </View>
  )
}
