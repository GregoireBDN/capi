import { PAGE_TILE_CORNER } from '@capi/shared/page-tile'
import type { ReactNode } from 'react'
import { useContext } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { flagFill } from '#/lib/flag'
import type { IconType } from '#/ui/Glyph'
import { T } from '#/ui/T'
import { HeadSlot, usePinned } from './head-slot'
import { HeadMain } from './HeadMain'
import type { PageMain } from './HeadMain'
import { BackTile, HeadBar } from './HeadBar'
import { WholeWords } from './HeadTitle'
import { TILE } from './head-places'
import type { HeadBack, HeadGroup } from './HeadBar'
import {
  DiscreetKey,
  SearchKey,
  SettingsKey,
  useHasSettingsKey,
} from './HeadKeys'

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
  words,
  main,
  group,
  icon,
  color,
  picture,
  back,
  bare = false,
  noFigure,
}: {
  title: string
  subtitle?: string
  /** Said folded too by a page with its own picture: a person's. */
  words?: string
  /** Its main action: a round key at the title's end. */
  main?: PageMain
  /**
   * One group at a time under tabs (Catégories, the owner's « Onglets »,
   * 2026-12-31): the tabs and what ends the title's line stay in the
   * header, folded or not. The page tells its `Screen` which is `shown`.
   */
  group?: HeadGroup
  icon?: IconType
  /**
   * The tile's colour: an envelope's own, an account's type's. The primary
   * without one.
   */
  color?: string
  /** Instead of the icon's tile: the home screen's calendar. */
  picture?: ReactNode
  /** The page above this one, where the « ‹ » leads: its name, its address. */
  back?: HeadBack
  /** Its picture and its name alone: a page over the whole app. */
  bare?: boolean
  /**
   * The page's figure never joins the folded header: an account's (the
   * owner, 2027-01-01, « pas besoin du montant »).
   */
  noFigure?: boolean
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
      words={picture ? words : subtitle}
      group={group}
      back={back}
      noFigure={noFigure}
    />,
  )
  usePinned('tabs', group?.tabs ?? null)
  const key = main && <HeadMain {...main} />
  if (held) return key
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
      {key}
      {!bare && (
        <>
          <SearchKey />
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
        borderRadius: TILE * PAGE_TILE_CORNER,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tone,
        boxShadow: `0 8px 18px -10px ${tone}`,
      }}
    >
      {flagFill(Icon, TILE, TILE * PAGE_TILE_CORNER) ?? (
        <Icon size={26} color={color ? '#ffffff' : theme.onPrimary} />
      )}
    </View>
  )
}
