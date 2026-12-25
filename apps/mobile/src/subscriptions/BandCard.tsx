import { ChevronDown } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import type { BandSection } from './sections'

/** A section band's fill: its colour, deep enough for white text (#1218). */
export const bandFill = (color: string) => mix(color, '#000000', 0.8)

/**
 * One section of Abonnements (#1218): a white card whose head is a band of
 * the section's colour, its icon, its title and, at its end, what it costs
 * a month or how many items wait.
 *
 * `folded`: an archive section (« Résiliés », « Ignorés »), its band grey
 * and its rows behind a tap; `open` unfolds it at first.
 */
export function BandCard({
  section,
  hint,
  end,
  spoken,
  action,
  folded = false,
  open = false,
  children,
}: {
  section: BandSection
  /** What the section is, in a few words, under its title. */
  hint?: string
  /** At the band's end, already written: « 86,40 € », « 3 ». */
  end: string
  /** The band in full, for VoiceOver: « Abonnements, 86,40 € par mois ». */
  spoken: string
  /** The whole card's action, on its own line in the band. */
  action?: ReactNode
  folded?: boolean
  open?: boolean
  children: ReactNode
}) {
  const theme = useTheme()
  const [shown, setShown] = useState(open)
  const Icon = section.icon
  const fill = folded ? theme.track : bandFill(theme[section.tone])
  const ink = folded ? theme.foreground : '#ffffff'
  const head = (
    <>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 11,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: folded ? theme.card : '#ffffff33',
        }}
      >
        <Icon size={20} color={folded ? theme.muted : ink} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={18} weight={700} color={ink} numberOfLines={1}>
          {section.title}
        </T>
        {hint && (
          <T
            size={14}
            color={folded ? theme.muted : '#ffffffd9'}
            numberOfLines={1}
          >
            {hint}
          </T>
        )}
      </View>
      <T
        size={16.5}
        weight={700}
        color={ink}
        tabular
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {end}
      </T>
    </>
  )
  const band = {
    minHeight: 54,
    gap: 11,
    paddingHorizontal: 13,
    paddingVertical: 9,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  }
  return (
    <Card style={{ overflow: 'hidden', borderRadius: radii.card }}>
      {folded ? (
        <Press
          sink={0.99}
          accessibilityLabel={spoken}
          accessibilityState={{ expanded: shown }}
          onPress={() => {
            haptic.key()
            setShown(!shown)
          }}
          style={[band, { backgroundColor: fill }]}
        >
          {head}
          <View style={{ transform: [{ rotate: shown ? '180deg' : '0deg' }] }}>
            <ChevronDown size={20} color={theme.muted} />
          </View>
        </Press>
      ) : (
        <View style={{ backgroundColor: fill }}>
          <View
            accessible
            accessibilityRole="header"
            accessibilityLabel={spoken}
            style={band}
          >
            {head}
          </View>
          {action && (
            <View
              style={{
                paddingHorizontal: 13,
                paddingBottom: 11,
                flexDirection: 'row',
              }}
            >
              {action}
            </View>
          )}
        </View>
      )}
      {(!folded || shown) && (
        <View style={{ paddingVertical: 4 }}>{children}</View>
      )}
    </Card>
  )
}

/**
 * A group of sections under one small capitalised line: « À traiter »,
 * « Ce qui part », « Rangés ».
 */
export function Zone({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 12 }}>
      <T
        size={13.5}
        weight={700}
        color={theme.muted}
        accessibilityRole="header"
        style={{
          paddingHorizontal: 5,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
        }}
      >
        {title}
      </T>
      {children}
    </View>
  )
}
