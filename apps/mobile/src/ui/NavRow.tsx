import type { menuLook, MenuTone } from '@capi/shared/menu-list'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import { ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { Card } from './Card'
import { Press } from './Press'
import { SettingTile } from './SettingTile'
import { T, TIGHT_TEXT } from './T'

const HEIGHT = 47
const DOT = 9

/** The app's colour for each block of the Menu, the web's own. */
const MENU_TONES: Record<MenuTone, Tone> = {
  pink: 'chart5',
  blue: 'primary',
  violet: 'chart7',
}

/** A page's white icon on its solid tile (#1934). */
export function NavTile({ glyph, tone }: ReturnType<typeof menuLook>) {
  const theme = useTheme()
  return <SettingTile glyph={glyph} color={theme[MENU_TONES[tone]]} />
}

/** One block of the Menu: its pages in a card, named for VoiceOver alone. */
export function NavBlock({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <Card accessibilityLabel={label} style={{ paddingVertical: 5 }}>
      {children}
    </Card>
  )
}

/**
 * One page of a block (#1934, the owner's « Blocs, comme Réglages »): its
 * solid icon, its name, at most a dot or a count, a chevron. 47 px high, so
 * that the Menu fits a phone without scrolling.
 */
export function NavRow({
  glyph,
  tone,
  label,
  dot,
  end,
  onPress,
}: {
  glyph: GlyphName
  tone: MenuTone
  label: string
  /** Something waits there: a green dot, and what it means for VoiceOver. */
  dot?: string
  /** Before the chevron: the count of « À faire ». */
  end?: ReactNode
  onPress: () => void
}) {
  const theme = useTheme()
  // One long word (« Remboursements ») still fits the narrowest phone.
  const narrow = useWindowDimensions().width < 360
  return (
    <Press
      sink={0.98}
      onPress={onPress}
      accessibilityLabel={dot ? `${label}, ${dot}` : undefined}
      style={{
        minHeight: HEIGHT,
        gap: 13,
        paddingVertical: 4,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <NavTile glyph={glyph} tone={tone} />
      <T
        size={narrow ? 16.5 : undefined}
        weight={500}
        numberOfLines={2}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ flex: 1 }}
      >
        {label}
      </T>
      {dot && (
        <View
          style={{
            width: DOT,
            height: DOT,
            borderRadius: DOT / 2,
            backgroundColor: theme.chart3,
          }}
        />
      )}
      {end}
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}
