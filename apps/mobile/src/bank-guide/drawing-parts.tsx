import { guideInk } from '@capi/shared/bank-guides'
import type { BankGuide } from '@capi/shared/bank-guides'
import { PencilLine } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { mix } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { T } from '#/ui/T'

/*
 * What the drawings of a bank's site and of its app share: the inks, the
 * words at a fixed size, the « Dessin » mark, and the phone around an
 * app's screen.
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

/** « Dessin », in the bar's two inks swapped: it reads on any colour. */
export function Mark({ guide }: { guide: BankGuide }) {
  const onBar = guideInk(guide.color)
  return (
    <View
      style={{
        height: 22,
        borderRadius: 11,
        paddingHorizontal: 9,
        gap: 5,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: onBar,
      }}
    >
      <PencilLine size={11} color={guide.color} />
      <Word color={guide.color} size={11} weight={600}>
        Dessin
      </Word>
    </View>
  )
}

/**
 * A screen of the bank's app: the top of a phone, cut by the drawing's
 * edge, so one sees at once it is not the website (the owner, 2026-12-28).
 */
export function PhoneFrame({
  guide,
  inks,
  children,
}: {
  guide: BankGuide
  inks: Inks
  children: ReactNode
}) {
  const onBar = guideInk(guide.color)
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
        <View style={{ backgroundColor: guide.color }}>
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
              gap: 8,
              paddingHorizontal: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Word color={onBar} size={13} weight={700}>
              {guide.name}
            </Word>
            <Mark guide={guide} />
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
