import type { ReactNode } from 'react'
import { useContext } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import type { IconType } from '#/ui/Glyph'
import { T } from '#/ui/T'
import { HeadSlot, usePinned } from './head-slot'
import { BackTile, HeadBar } from './HeadBar'
import { WholeWords } from './HeadTitle'
import type { HeadBack, HeadGroup } from './HeadBar'
import {
  DiscreetKey,
  SearchKey,
  SettingsKey,
  useHasSettingsKey,
} from './HeadKeys'

const TILE = 54

/**
 * The top of every page: its picture, its name, at most a few words, and the
 * eye of « Mode discret ». In a `Screen` it stays in sight while the page
 * scrolls (`HeadBar`). A page opened from another goes back by its picture,
 * which then wears a « ‹ » and leads where it says, whatever was open
 * before: to the page under it when it is that one, in its place otherwise.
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
  field,
}: {
  title: string
  subtitle?: string
  /**
   * One group at a time under tabs (Catégories, the owner's « Onglets »,
   * 2026-12-31): the tabs and what ends the title's line stay in the
   * header, folded or not. The page tells its `Screen` which is `shown`.
   */
  group?: HeadGroup
  icon?: IconType
  /** The tile's colour: an envelope's own. The primary without one. */
  color?: string
  /** Instead of the icon's tile: the home screen's calendar. */
  picture?: ReactNode
  /** The page above this one, where the « ‹ » leads: its name, its address. */
  back?: HeadBack
  /** Its picture and its name alone: a page over the whole app. */
  bare?: boolean
  /** The magnifier: not on the home screen, which has the field itself. */
  search?: boolean
  /**
   * The page's own field in small, which takes the title's place on the
   * folded line once the page's (`useHeadField`) has slid under it. No
   * figure goes there then.
   */
  field?: ReactNode
}) {
  const settings = useHasSettingsKey()
  const held = useContext(HeadSlot) !== null
  const tile = picture ?? (icon && <PageTile icon={icon} color={color} />)
  usePinned(
    'head',
    <HeadBar
      title={title}
      tile={tile}
      subtitle={subtitle}
      // A page with its own picture says it there (the home's calendar
      // leaf: the owner, 2026-12-27, « pas besoin du dimanche »).
      words={picture ? undefined : subtitle}
      group={group}
      back={back}
      search={search}
      field={field}
    />,
  )
  usePinned('tabs', group?.tabs ?? null)
  if (held) return null
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      {back ? <BackTile back={back}>{tile}</BackTile> : tile}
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
        <WholeWords under={null} subtitle={subtitle} />
      </View>
      {group?.end}
      {!bare && (
        <>
          {search && <SearchKey />}
          <DiscreetKey />
          {settings && <SettingsKey />}
        </>
      )}
    </View>
  )
}

function PageTile({ icon: Icon, color }: { icon: IconType; color?: string }) {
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
