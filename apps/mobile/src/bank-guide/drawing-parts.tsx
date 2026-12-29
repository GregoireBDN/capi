import { guideInk } from '@capi/shared/bank-guides'
import type { BankGuide } from '@capi/shared/bank-guides'
import { Check } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { mix } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T } from '#/ui/T'

/*
 * What the drawings of a bank's site and of its app share: the inks, the
 * words at a fixed size, and the phone around an app's screen.
 */

/** The colours of a drawing: the phone's theme, then the bank's two. */
export interface Inks {
  theme: Theme
  paper: string
  grey: string
  soft: string
  accent: string
  onAccent: string
  /** A phone's narrow screen: a row drops its last grey line. */
  narrow: boolean
}

export function Word({
  children,
  color,
  size = 12,
  weight = 500,
}: {
  children: string
  color: string
  size?: number
  weight?: 400 | 500 | 600 | 700
}) {
  return (
    <T
      size={size}
      weight={weight}
      color={color}
      numberOfLines={1}
      allowFontScaling={false}
    >
      {children}
    </T>
  )
}

/**
 * A screen of the bank's app: the top of a phone, cut by the drawing's
 * edge, so one sees at once it is not the website (the owner, 2026-12-28).
 */
export function PhoneFrame({
  guide,
  title,
  action,
  inks,
  children,
}: {
  guide: BankGuide
  /** The page's own title, else the bank's name. */
  title?: string
  /** What sits at the right of the bar. */
  action?: ReactNode
  inks: Inks
  children: ReactNode
}) {
  const bar = guide.appColor ?? guide.color
  const onBar = guideInk(bar)
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: inks.soft }}>
      <View
        style={{
          flex: 1,
          width: 216,
          marginTop: 14,
          borderWidth: 5,
          borderBottomWidth: 0,
          borderColor: mix(inks.theme.foreground, inks.paper, 0.8),
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
          overflow: 'hidden',
          backgroundColor: inks.paper,
        }}
      >
        <View style={{ backgroundColor: bar }}>
          <View
            style={{
              width: 52,
              height: 6,
              marginTop: 6,
              borderRadius: 3,
              opacity: 0.35,
              alignSelf: 'center',
              backgroundColor: onBar,
            }}
          />
          <View
            style={{
              height: 36,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Word color={onBar} size={13} weight={700}>
              {title ?? guide.name}
            </Word>
            {action}
          </View>
        </View>
        <View
          style={{
            flex: 1,
            gap: 10,
            paddingHorizontal: 12,
            paddingVertical: 10,
            justifyContent: 'center',
          }}
        >
          {children}
        </View>
      </View>
    </View>
  )
}

/** The mark before a choice: a round one, or a square one to tick. */
export function ChoiceMark({
  as,
  on,
  inks,
}: {
  as: 'radio' | 'check'
  on: boolean
  inks: Inks
}) {
  const ticked = on && as === 'check'
  return (
    <View
      style={{
        width: 15,
        height: 15,
        borderWidth: 1.5,
        borderRadius: as === 'radio' ? 8 : 3,
        alignItems: 'center',
        justifyContent: 'center',
        borderColor: on
          ? inks.accent
          : mix(inks.theme.foreground, inks.paper, 0.4),
        backgroundColor: ticked ? inks.accent : 'transparent',
      }}
    >
      {on && as === 'radio' && (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: inks.accent,
          }}
        />
      )}
      {ticked && <Check size={11} strokeWidth={3} color={inks.onAccent} />}
    </View>
  )
}

/** The page's own title, in a band across the screen. */
export function TitleBand({
  guide,
  children,
}: {
  guide: BankGuide
  children: string
}) {
  const color = guide.band ?? guide.color
  return (
    <View
      style={{
        height: 30,
        paddingHorizontal: 14,
        justifyContent: 'center',
        backgroundColor: color,
      }}
    >
      <Word color={guideInk(color)} weight={600}>
        {children}
      </Word>
    </View>
  )
}
