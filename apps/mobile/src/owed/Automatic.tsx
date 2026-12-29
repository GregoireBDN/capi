import { Check, HandCoins } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ContactOwedDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { setPayAhead } from './queries'

const HEIGHT = 56

/**
 * The standing choice with someone, « Automatique » at the bottom of their
 * page, as a pill to tick (the owner's ask, 2026-12-13, no switches):
 * « Régler d'avance » (#1070) once something is shared with them each month,
 * or while on: their money in repays what they owe, then pays their charges
 * to come ahead.
 */
export function Automatic({ data }: { data: ContactOwedDto }) {
  const theme = useTheme()
  const { contact } = data
  // What was just tapped, until the page is read again.
  const [asked, setAsked] = useState<boolean | null>(null)
  const shown =
    contact.alwaysPayAhead ||
    data.sharedItems.some((item) => item.direction === 'debit')
  if (!shown) return null
  const on = asked ?? contact.alwaysPayAhead
  function flip() {
    const next = !on
    haptic.choice()
    setAsked(next)
    setPayAhead(contact.id, next)
      .then(
        () =>
          toast({
            text: next
              ? `Virements de ${contact.name} réglés d’avance`
              : `Plus de règlement d’avance avec ${contact.name}`,
          }),
        (error: unknown) => {
          haptic.refused()
          toastFailed(saveFailure(error))
        },
      )
      .finally(() => setAsked(null))
  }
  return (
    <View style={{ gap: 8 }}>
      <T
        size={16}
        weight={600}
        color={theme.muted}
        accessibilityRole="header"
        style={{ paddingHorizontal: 10 }}
      >
        Automatique
      </T>
      <Press
        sink={0.98}
        disabled={asked !== null}
        accessibilityRole="checkbox"
        accessibilityLabel="Régler d’avance"
        accessibilityState={{ checked: on, busy: asked !== null }}
        onPress={flip}
        style={{
          minHeight: HEIGHT,
          borderRadius: HEIGHT / 2,
          gap: 12,
          paddingLeft: 10,
          paddingRight: 16,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: on ? theme.card : theme.track,
          boxShadow: on ? theme.shadow : undefined,
        }}
      >
        <Disc icon={HandCoins} color={theme.primary} />
        <T
          weight={500}
          color={on ? theme.foreground : theme.muted}
          numberOfLines={1}
          style={{ flex: 1 }}
        >
          Régler d’avance
        </T>
        {on && (
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.primary,
            }}
          >
            <Check size={15} strokeWidth={3.5} color={theme.onPrimary} />
          </View>
        )}
      </Press>
    </View>
  )
}
