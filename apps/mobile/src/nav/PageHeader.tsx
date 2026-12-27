import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { ChevronLeft, Eye, EyeOff } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useContext } from 'react'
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
import { InHeader } from '#/ui/TurnLine'
import { HeadUnder, usePinned } from './head-slot'

const TILE = 54

/**
 * The top of every page: its picture, its name, at most a few words, and the
 * eye of « Mode discret ». In a `Screen` it stays in sight while the page
 * scrolls. A page opened from another goes back by its picture, which then
 * wears a « ‹ » and leads where it says, whatever was open before: to the
 * page under it when it is that one, in its place otherwise.
 */
export function PageHeader({
  title,
  subtitle,
  icon,
  color,
  picture,
  back,
  beside,
}: {
  title: string
  subtitle?: string
  icon?: LucideIcon
  /** The tile's colour: an envelope's own. The primary without one. */
  color?: string
  /** Instead of the icon's tile: the home screen's calendar. */
  picture?: ReactNode
  /** The page above this one, where the « ‹ » leads: its name, its address. */
  back?: {
    label: string
    href: Href
  }
  /** Beside the eye: a round key, the crossed-out cloud without a network. */
  beside?: ReactNode
}) {
  const tile = picture ?? (icon && <PageTile icon={icon} color={color} />)
  const bar = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      {back ? (
        <Press
          sink={0.94}
          accessibilityLabel={`Retour à ${back.label}`}
          onPress={() => {
            haptic.key()
            router.dismissTo(back.href)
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
        <UnderTitle subtitle={subtitle} />
      </View>
      {beside}
      <DiscreetKey />
    </View>
  )
  return usePinned('head', bar) ? null : bar
}

/**
 * Under the title: the month's or the year's ‹ › when the page pinned
 * some, else its few words.
 */
function UnderTitle({ subtitle }: { subtitle?: string }) {
  const theme = useTheme()
  const pinned = useContext(HeadUnder)
  if (pinned)
    return (
      <View style={{ marginTop: 3 }}>
        <InHeader.Provider value>{pinned}</InHeader.Provider>
      </View>
    )
  if (!subtitle) return null
  return (
    <T weight={600} color={theme.primary} numberOfLines={1}>
      {subtitle}
    </T>
  )
}

function PageTile({ icon: Icon, color }: { icon: LucideIcon; color?: string }) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  return (
    <View
      style={{
        width: TILE,
        height: TILE,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone,
        boxShadow: `0 8px 18px -10px ${tone}`,
      }}
    >
      <Icon size={26} color={color ? '#ffffff' : theme.onPrimary} />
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
