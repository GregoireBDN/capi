import { router } from 'expo-router'
import { Sparkles, X } from 'lucide-react-native'
import { View } from 'react-native'
import { displayLabel } from '@capi/shared/transaction-labels'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { offerRule } from './rule-offer'
import type { RuleOffer } from './rule-offer'

/**
 * After a category was corrected (#1264): the offer to make it a rule for
 * the operations alike. It opens the rule's panel, filled in; ✕ drops it.
 */
export function RuleOfferCard({ offer }: { offer: RuleOffer }) {
  return (
    <Card style={{ padding: 14, gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T size={17} style={{ flex: 1 }} numberOfLines={3}>
          « {displayLabel(offer.transaction)} » classée dans{' '}
          <T size={17} weight={600}>
            {offer.category.name}
          </T>
        </T>
        <RoundKey
          label="Ignorer"
          icon={X}
          onPress={() => {
            haptic.key()
            offerRule(null)
          }}
        />
      </View>
      <Button
        kind="quiet"
        icon={Sparkles}
        label="Créer une règle"
        onPress={() => {
          haptic.open()
          router.push({ pathname: '/regle', params: { offer: '1' } })
        }}
      />
    </Card>
  )
}
