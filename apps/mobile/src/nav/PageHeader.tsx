import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { ChevronLeft, Eye, EyeOff, Search } from 'lucide-react-native'
import { useContext } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { toggleDiscreet } from '#/lib/device'
import { useDiscreet } from '#/lib/discreet'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import type { IconType } from '#/ui/Glyph'
import { Press } from '#/ui/Press'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'
import { InHeader } from '#/ui/TurnLine'
import { FeedbackKey } from './FeedbackKey'
import { HeadSlot, HeadUnder, usePinned } from './head-slot'

const TILE = 54
const SMALL_TILE = 28
/** The home screen's leaf is 66 wide: 28 in the folded line. */
const SMALL_PICTURE = 28 / 66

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
  group,
  icon,
  color,
  picture,
  back,
  bare = false,
  search = true,
}: {
  title: string
  subtitle?: string
  /**
   * The group the page shows, one at a time under tabs (Catégories, the
   * owner's « Onglets », 2026-12-31): what ends the title's line, always
   * there, and once the page has moved its name in small under the title.
   */
  group?: HeadGroup
  icon?: IconType
  /** The tile's colour: an envelope's own. The primary without one. */
  color?: string
  /** Instead of the icon's tile: the home screen's calendar. */
  picture?: ReactNode
  /** The page above this one, where the « ‹ » leads: its name, its address. */
  back?: {
    label: string
    href: Href
  }
  /** Its picture and its name alone: a page over the whole app. */
  bare?: boolean
  /** The magnifier: not on the home screen, which has the field itself. */
  search?: boolean
}) {
  const held = useContext(HeadSlot) !== null
  const tile = picture ?? (icon && <PageTile icon={icon} color={color} />)
  const goBack = () => {
    haptic.key()
    if (back) router.dismissTo(back.href)
  }
  const keys = (
    <>
      <FeedbackKey />
      {search && <SearchKey />}
      <DiscreetKey />
    </>
  )
  const bar = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      {back ? (
        <Press
          sink={0.94}
          accessibilityLabel={`Retour à ${back.label}`}
          onPress={goBack}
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
      {group?.end}
      {/* In a page the keys go beside « Capi », on the line above. */}
      {!held && !bare && keys}
    </View>
  )
  // Once the page has moved: one small line, the way back first.
  const smallTile = picture ? (
    <SmallPicture>{picture}</SmallPicture>
  ) : (
    icon && <PageTile icon={icon} color={color} small />
  )
  const small = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {back && smallTile ? (
        // The page's icon stays (the owner, 2026-12-27), « ‹ » a mark on
        // its corner, as on the whole header and on the website.
        <Press
          sink={0.9}
          hitSlop={9}
          accessibilityLabel={`Retour à ${back.label}`}
          onPress={goBack}
        >
          {smallTile}
          <BackBadge small />
        </Press>
      ) : (
        smallTile
      )}
      <SmallTitle title={title} group={group} />
      <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
        {/* A page with its own picture says it there (the home's calendar
            leaf: the owner, 2026-12-27, « pas besoin du dimanche »). */}
        <SmallEnd group={group} subtitle={picture ? undefined : subtitle} />
      </View>
    </View>
  )
  usePinned('small', small)
  usePinned('keys', keys)
  return usePinned('head', bar) ? null : bar
}

type HeadGroup = { name: string; end: ReactNode }

/** The folded title, the group shown in small under it. */
function SmallTitle({ title, group }: { title: string; group?: HeadGroup }) {
  const theme = useTheme()
  return (
    <View style={{ flexShrink: 1 }}>
      <T
        size={17}
        weight={600}
        accessibilityRole="header"
        numberOfLines={1}
        style={group ? { lineHeight: 19 } : undefined}
      >
        {title}
      </T>
      {group && (
        <T
          size={12.5}
          weight={600}
          color={theme.primary}
          numberOfLines={1}
          style={{ lineHeight: 14 }}
        >
          {group.name}
        </T>
      )}
    </View>
  )
}

/** The end of the folded line: what the group offers, else a few words. */
function SmallEnd({
  group,
  subtitle,
}: {
  group?: HeadGroup
  subtitle?: string
}) {
  if (!group) return <UnderTitle subtitle={subtitle} />
  return (
    // A step smaller, as the title: clear of the round keys above.
    <View style={{ transform: [{ scale: 0.88 }], transformOrigin: 'right' }}>
      {group.end}
    </View>
  )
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
      <View style={{ marginTop: 3, maxWidth: '100%' }}>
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

function PageTile({
  icon: Icon,
  color,
  small = false,
}: {
  icon: IconType
  color?: string
  /** In the folded header's line. */
  small?: boolean
}) {
  const theme = useTheme()
  const tone = color ?? theme.primary
  const side = small ? SMALL_TILE : TILE
  return (
    <View
      style={{
        width: side,
        height: side,
        borderRadius: small ? 9 : 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone,
        boxShadow: small ? undefined : `0 8px 18px -10px ${tone}`,
      }}
    >
      <Icon
        size={small ? 15 : 26}
        color={color ? '#ffffff' : theme.onPrimary}
      />
    </View>
  )
}

/**
 * The page's own picture in the folded line (the home screen's calendar
 * leaf, the owner, 2026-12-27: always there): the same, drawn small.
 */
function SmallPicture({ children }: { children: ReactNode }) {
  return (
    <View style={{ width: SMALL_TILE, height: SMALL_TILE + 4 }}>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          transformOrigin: 'top left',
          transform: [{ scale: SMALL_PICTURE }],
        }}
      >
        {children}
      </View>
    </View>
  )
}

function BackBadge({ small = false }: { small?: boolean }) {
  const theme = useTheme()
  const size = small ? 16 : 26
  const out = small ? -5 : -7
  return (
    <View
      style={{
        position: 'absolute',
        left: out,
        bottom: out,
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <ChevronLeft
        size={small ? 12 : 18}
        color={theme.primary}
        strokeWidth={small ? 2.8 : 2.4}
      />
    </View>
  )
}

/** The search that finds anything (#1570), from every page, before the eye. */
function SearchKey() {
  return (
    <RoundKey
      kind="card"
      label="Rechercher"
      icon={Search}
      onPress={() => {
        haptic.open()
        router.push('/rechercher')
      }}
    />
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
