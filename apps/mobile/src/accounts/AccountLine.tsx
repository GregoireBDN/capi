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
import { T, TIGHT_TEXT } from '#/ui/T'
import { gainColor } from './tones'

/** What VoiceOver says of a row's second figure. */
function spoken(aside: ReturnType<typeof rowAside>): string {
  if (!aside) return ''
  if (aside.tone !== 'stale') return `, ${aside.text}`
  return aside.text === 'à mettre à jour'
    ? ', à mettre à jour'
    : `, à mettre à jour, valeur du ${aside.text}`
}

/**
 * One account of Patrimoine, a card of its own (#344, « D. Nom puis
 * chiffres »): its kind's disc, its name, its value, and under the value
 * its rate in the gain's colour, or the day of a value to update in amber.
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
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        onPress={() => {
          haptic.open()
          router.push(
            account.link === 'crypto' ? '/crypto' : `/accounts/${account.id}`,
          )
        }}
        accessibilityLabel={`${account.name}, ${value}${estimated ? ' (estimé)' : ''}${spoken(aside)}`}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={icon} color={theme[tone]} />
        <T weight={500} numberOfLines={2} style={{ flex: 1 }}>
          {account.name}
        </T>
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
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              {aside.tone === 'stale' && (
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: theme.amber,
                  }}
                />
              )}
              <T
                size={15.5}
                weight={aside.tone === 'stale' ? 500 : 400}
                tabular
                numberOfLines={1}
                maxFontSizeMultiplier={TIGHT_TEXT}
                color={
                  aside.tone === 'stale'
                    ? theme.amber
                    : gainColor(aside.tone, theme)
                }
              >
                {aside.text}
              </T>
            </View>
          )}
        </View>
      </Press>
    </Card>
  )
}
