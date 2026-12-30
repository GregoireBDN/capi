import { numberedScreen, SCREEN_APPS } from '@capi/shared/capture-setup'
import type { SetupScreen } from '@capi/shared/capture-setup'
import { Check } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { Defs, LinearGradient, Path, Rect, Stop, Svg } from 'react-native-svg'
import { pale, useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

/*
 * The iPhone's screen at a step (#1806, the owner's « Écran et pastilles »,
 * 2026-12-30; the web's `PhoneScreen`): a drawing in few lines of
 * Raccourcis, of the iPhone's settings or of its share sheet, what to tap
 * ringed in blue and numbered. A drawing, never a copy of iOS: the words of
 * `@capi/shared/capture-setup`, no card name, no amount. It is a telephone
 * (his ask, 2026-12-30): rounded at the top with its island, as wide as the
 * card lets it, and cut by the card's foot, never closed at the bottom.
 * A step's sentence
 * is written in the screen's field, its « Copier » on the field's corner
 * (`corner`, the owner's « La phrase dans l'écran », 2026-12-30): the one
 * real key of the drawing, so the rest alone is hidden from VoiceOver.
 */

const WIDTH = 310
/** Not read aloud: the step's own words say it. */
const UNREAD = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const
const BADGE = 22

/** The ring around what to tap. */
function useRing(): ViewStyle {
  const theme = useTheme()
  return {
    boxShadow: `0px 0px 0px 3px ${theme.primary}`,
    backgroundColor: pale(theme.primary, theme.card, theme),
  }
}

/** The number on what to tap, at its corner. */
function Hit({ n }: { n: number }) {
  const theme = useTheme()
  return (
    <View
      style={{
        position: 'absolute',
        top: -9,
        right: -9,
        width: BADGE,
        height: BADGE,
        borderRadius: BADGE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
        boxShadow: `0px 0px 0px 2px ${theme.card}`,
      }}
    >
      <T
        size={12}
        weight={700}
        color={theme.onPrimary}
        maxFontSizeMultiplier={1}
      >
        {String(n)}
      </T>
    </View>
  )
}

/**
 * Raccourcis's mark, redrawn: two tilted squares over one another on a
 * dark tile. Apple's own picture is not in the repository.
 */
export function ShortcutsMark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 34 34">
      <Defs>
        <LinearGradient id="a" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ff5fa2" />
          <Stop offset="1" stopColor="#ff9d4d" />
        </LinearGradient>
        <LinearGradient id="b" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#31d6f5" />
          <Stop offset="1" stopColor="#4b6bff" />
        </LinearGradient>
      </Defs>
      <Rect width={34} height={34} rx={9} fill="#1d1f3a" />
      <Rect
        x={10}
        y={6}
        width={14}
        height={14}
        rx={4}
        transform="rotate(45 17 13)"
        fill="url(#a)"
      />
      <Rect
        x={10}
        y={14}
        width={14}
        height={14}
        rx={4}
        transform="rotate(45 17 21)"
        fill="url(#b)"
        opacity={0.9}
      />
    </Svg>
  )
}

/** The app a step happens in: its mark when Capi draws one, its name. */
export function ScreenApp({ screen }: { screen: SetupScreen }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      {screen.app === 'shortcuts' && <ShortcutsMark />}
      <T size={16} weight={600}>
        {SCREEN_APPS[screen.app]}
      </T>
    </View>
  )
}

/** A round key of the screen's top, as iOS draws them. */
function TopKey({ children, hit = 0 }: { children: ReactNode; hit?: number }) {
  const theme = useTheme()
  const ring = useRing()
  return (
    <View
      style={[
        {
          height: 28,
          minWidth: 28,
          borderRadius: 14,
          paddingHorizontal: 8,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.card,
        },
        hit > 0 && ring,
      ]}
    >
      {children}
      {hit > 0 && <Hit n={hit} />}
    </View>
  )
}

/** The telephone's lower half, hung from the card's top: the key to tap. */
function PhoneFoot({ sign, hit }: { sign: string; hit: number }) {
  const theme = useTheme()
  const ring = useRing()
  return (
    <View
      {...UNREAD}
      style={{
        width: WIDTH,
        maxWidth: '100%',
        minHeight: 200,
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 16,
        borderBottomLeftRadius: 40,
        borderBottomRightRadius: 40,
        borderWidth: 6,
        borderTopWidth: 0,
        borderColor: theme.foreground,
        backgroundColor: theme.background,
        paddingBottom: 9,
      }}
    >
      <View
        style={[
          {
            width: 52,
            height: 52,
            borderRadius: 26,
            alignItems: 'center',
            justifyContent: 'center',
          },
          ring,
        ]}
      >
        <T size={28} maxFontSizeMultiplier={1}>
          {sign}
        </T>
        <Hit n={hit} />
      </View>
      <View
        style={{
          width: 104,
          height: 4,
          borderRadius: 2,
          backgroundColor: theme.foreground,
        }}
      />
    </View>
  )
}

export function PhoneScreen({
  screen,
  corner,
}: {
  screen: SetupScreen
  /** The key on the corner of the field the sentence is written in. */
  corner?: ReactNode
}) {
  const theme = useTheme()
  const ring = useRing()
  const { groups, actionHit, footHit } = numberedScreen(screen)
  if (screen.foot) return <PhoneFoot sign={screen.foot} hit={footHit} />
  return (
    <View
      style={{
        width: WIDTH,
        maxWidth: '100%',
        flexGrow: 1,
        borderTopLeftRadius: 40,
        borderTopRightRadius: 40,
        borderWidth: 6,
        borderBottomWidth: 0,
        borderColor: theme.foreground,
        backgroundColor: theme.background,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 26,
        gap: 9,
      }}
    >
      <View
        {...UNREAD}
        style={{
          width: 68,
          height: 19,
          borderRadius: 10,
          marginBottom: 3,
          alignSelf: 'center',
          backgroundColor: theme.foreground,
        }}
      />
      <View
        {...UNREAD}
        style={{ flexDirection: 'row', justifyContent: 'space-between' }}
      >
        <TopKey>
          {/* iOS's own back mark, drawn here: the panels' ‹ is PanelTop's. */}
          <Svg width={13} height={13} viewBox="0 0 16 16" fill="none">
            <Path
              d="M10 3 5 8l5 5"
              stroke={theme.foreground}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </TopKey>
        {screen.action && (
          <TopKey hit={actionHit}>
            <T size={13} weight={500} maxFontSizeMultiplier={1}>
              {screen.action}
            </T>
          </TopKey>
        )}
      </View>
      <View {...UNREAD}>
        <T
          size={19}
          weight={700}
          maxFontSizeMultiplier={1}
          style={{ paddingHorizontal: 4 }}
        >
          {screen.title}
        </T>
      </View>
      {groups.map((group, i) => (
        <View key={i} style={{ gap: 5 }}>
          {group.label && (
            <View {...UNREAD}>
              <T
                size={11}
                weight={500}
                color={theme.muted}
                maxFontSizeMultiplier={1}
                style={{ paddingHorizontal: 9 }}
              >
                {group.label}
              </T>
            </View>
          )}
          <View style={{ backgroundColor: theme.card, borderRadius: 13 }}>
            {group.rows.map((row) => (
              <View
                key={row.text}
                style={[
                  {
                    minHeight: 34,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    borderRadius: 11,
                    paddingHorizontal: 9,
                  },
                  (row.hit > 0 || row.typed) && ring,
                  row.typed && { paddingTop: 9, paddingBottom: 24 },
                ]}
              >
                <View {...UNREAD} style={{ flex: 1 }}>
                  <T
                    size={row.typed ? 13.5 : 13}
                    numberOfLines={row.typed ? undefined : 1}
                    maxFontSizeMultiplier={1}
                    style={row.typed ? { lineHeight: 18.5 } : undefined}
                  >
                    {row.text}
                  </T>
                </View>
                {row.typed && corner ? (
                  <View
                    style={{ position: 'absolute', right: -8, bottom: -17 }}
                  >
                    {corner}
                  </View>
                ) : null}
                {row.ticked && (
                  <Check size={15} strokeWidth={3} color={theme.primary} />
                )}
                {row.hit > 0 && <Hit n={row.hit} />}
              </View>
            ))}
          </View>
        </View>
      ))}
    </View>
  )
}
