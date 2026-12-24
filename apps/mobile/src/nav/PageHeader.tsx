import { router } from 'expo-router'
import { ChevronLeft, Eye, EyeOff } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { toggleDiscreet } from '#/lib/device'
import { useDiscreet } from '#/lib/discreet'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const TILE = 54

/**
 * The top of every page: its picture, its name, at most a few words, and the
 * eye of « Mode discret ». A page opened from another goes back by its
 * picture, which then wears a « ‹ », as well as by the iPhone's own swipe.
 */
export function PageHeader({
  title,
  subtitle,
  icon,
  picture,
  back,
}: {
  title: string
  subtitle?: string
  icon?: LucideIcon
  /** Instead of the icon's tile: the home screen's calendar. */
  picture?: ReactNode
  /** The page before this one: its name, and its address if none was open. */
  back?: {
    label: string
    href: '/menu' | '/owed' | '/budget' | '/subscriptions' | '/accounts'
  }
}) {
  const theme = useTheme()
  const tile = picture ?? (icon && <PageTile icon={icon} />)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      {back ? (
        <Press
          sink={0.94}
          accessibilityLabel={`Retour à ${back.label}`}
          onPress={() => {
            haptic.key()
            if (router.canGoBack()) router.back()
            else router.replace(back.href)
          }}
        >
          {tile}
          <BackBadge />
        </Press>
      ) : (
        tile
      )}
      <View style={{ flex: 1 }}>
        <T
          size={27}
          weight={600}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {title}
        </T>
        {subtitle && (
          <T weight={600} color={theme.primary} numberOfLines={1}>
            {subtitle}
          </T>
        )}
      </View>
      <DiscreetKey />
    </View>
  )
}

function PageTile({ icon: Icon }: { icon: LucideIcon }) {
  const theme = useTheme()
  return (
    <View
      style={{
        width: TILE,
        height: TILE,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
        boxShadow: `0 8px 18px -10px ${theme.primary}`,
      }}
    >
      <Icon size={26} color={theme.onPrimary} />
    </View>
  )
}

function BackBadge() {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        left: -7,
        bottom: -7,
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <ChevronLeft size={18} color={theme.primary} strokeWidth={2.4} />
    </View>
  )
}

/** The eye: open while the amounts show, crossed while they are hidden. */
function DiscreetKey() {
  const discreet = useDiscreet()
  return (
    <RoundKey
      kind="card"
      label={discreet ? 'Afficher les montants' : 'Masquer les montants'}
      icon={discreet ? EyeOff : Eye}
      onPress={() => {
        haptic.key()
        // It may still say an amount.
        toast(null)
        toggleDiscreet()
      }}
    />
  )
}
