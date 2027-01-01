import { rowAside } from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { formatCents } from '@capi/shared/money'
import { router } from 'expo-router'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { StaleNote } from '#/ui/StaleNote'
import { T, TIGHT_TEXT } from '#/ui/T'
import { gainColor } from './tones'

/**
 * One account of Patrimoine, a card of its own (#344, « D. Nom puis
 * chiffres »): its kind's disc, its name, « À mettre à jour » under it when
 * its value is old, its value and under it its rate in the gain's colour.
 * The card opens the account, or Crypto for the crypto accounts' one row.
 */
export function AccountLine({ account }: { account: AccountListItem }) {
  const theme = useTheme()
  const { icon, tone } = ACCOUNT_ICONS[account.type]
  const aside = rowAside(account)
  const estimated = account.valueEstimated === true
  const value =
    account.valueCents === null ? '—' : formatCents(account.valueCents)
  // An estimated month end (#939) after « ≈ », « estimé » for VoiceOver.
  const figure = estimated ? `≈ ${value}` : value
  return (
    <Card>
      <Press
        sink={0.98}
        onPress={() => {
          haptic.open()
          router.push(
            account.link === 'crypto' ? '/crypto' : `/accounts/${account.id}`,
          )
        }}
        accessibilityLabel={`${account.name}, ${value}${estimated ? ' (estimé)' : ''}${account.stale ? ', à mettre à jour' : ''}${aside ? `, ${aside.text}` : ''}`}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={icon} color={theme[tone]} solid />
        <View style={{ flex: 1, gap: 3 }}>
          <T weight={500} numberOfLines={2}>
            {account.name}
          </T>
          {account.stale && <StaleNote />}
        </View>
        <View style={{ maxWidth: '62%', alignItems: 'flex-end', gap: 2 }}>
          <T
            weight={600}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={TIGHT_TEXT}
            // An estimate leans, as on the web (#939).
            style={estimated ? { fontStyle: 'italic' } : undefined}
          >
            {figure}
          </T>
          {aside && (
            <T
              size={15.5}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
              color={gainColor(aside.tone, theme)}
            >
              {aside.text}
            </T>
          )}
        </View>
      </Press>
    </Card>
  )
}
