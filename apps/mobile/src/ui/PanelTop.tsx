import { ChevronLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from './RoundKey'
import { T, TIGHT_TEXT } from './T'

/** The room around every page of a panel: ‹ is at the same place in all. */
export const PANEL_ROOM = { padding: 18, paddingTop: 20, gap: 16 }

/** The first row's height, ‹'s own. */
export const PANEL_TOP = 44

/** What ‹ says to VoiceOver, and where it goes. */
export interface PanelBack {
  label: string
  onPress: () => void
  disabled?: boolean
}

/** ‹ to the page before, when there is one. */
export const backTo = (
  onPress: (() => void) | undefined,
  label = 'Retour',
): PanelBack | undefined => onPress && { label, onPress }

/**
 * ‹ of a panel, always the same white disc in the panel's top left corner
 * (#1707, the owner's « En haut à gauche »). A panel opened directly has
 * none: it slides down.
 */
export function PanelBackKey({ label, onPress, disabled }: PanelBack) {
  return (
    <View style={{ position: 'absolute', top: 0, left: 0, zIndex: 1 }}>
      <RoundKey
        kind="card"
        label={label}
        icon={ChevronLeft}
        disabled={disabled}
        onPress={() => {
          haptic.key()
          onPress()
        }}
      />
    </View>
  )
}

/**
 * The top of every page of a panel: ‹ at its place, the title in the middle,
 * one round key at the end. A money card draws its own, with its badge in
 * the title's place (`MoneyCard`).
 */
export function PanelTop({
  title,
  heading,
  about,
  leading,
  crown,
  end,
  back,
}: {
  title: string
  /** The title drawn another way than its plain words (a name in colour). */
  heading?: ReactNode
  /** A few muted words under the title. */
  about?: string
  /** Before the title: what the page is about, a disc. */
  leading?: ReactNode
  /** Over the title, in the middle: a drawing of what the page is about. */
  crown?: ReactNode
  /** At the other end: one key, 44 points like ‹ for the title's sake. */
  end?: ReactNode
  back?: PanelBack
}) {
  const theme = useTheme()
  const align = leading ? 'left' : 'center'
  return (
    <View
      style={{
        minHeight: PANEL_TOP,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {back && <PanelBackKey {...back} />}
      {/* As much on both sides: the title is in the middle of the panel. */}
      {(back || end) && <View style={{ width: PANEL_TOP }} />}
      <View
        style={{
          flex: 1,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {leading}
        <View style={{ flexShrink: 1, gap: crown ? 10 : 0 }}>
          {crown}
          <T
            size={crown ? 24 : 20}
            weight={600}
            accessibilityRole="header"
            accessibilityLabel={title}
            maxFontSizeMultiplier={TIGHT_TEXT}
            numberOfLines={2}
            style={{ textAlign: align }}
          >
            {heading ?? title}
          </T>
          {about && (
            <T
              size={15.5}
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
              numberOfLines={3}
              style={{ textAlign: align }}
            >
              {about}
            </T>
          )}
        </View>
      </View>
      {end ?? (back && <View style={{ width: PANEL_TOP }} />)}
    </View>
  )
}
