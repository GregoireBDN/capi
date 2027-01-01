import type { GlyphName } from '@capi/shared/phosphor.gen'
import { Pressable, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { SettingTile } from './SettingTile'
import { SoonTag } from './SoonTag'
import { T } from './T'
import { Toggle } from './Toggle'

/** A line of Réglages: its solid icon, its name, a few words, its switch. */
export function TileSwitchRow({
  glyph,
  color,
  title,
  line,
  value,
  disabled = false,
  soon = false,
  marked = false,
  onChange,
}: {
  glyph: GlyphName
  color: string
  title: string
  line?: string
  value: boolean
  disabled?: boolean
  /** Not open yet: greyed, « Bientôt » in the switch's place. */
  soon?: boolean
  /** The row a link led to. */
  marked?: boolean
  onChange: (value: boolean) => void
}) {
  const theme = useTheme()
  // The whole line answers: the switch alone is under 44 points tall.
  return (
    <Pressable
      accessible={soon}
      disabled={disabled || soon}
      onPress={() => {
        haptic.key()
        onChange(!value)
      }}
      style={{
        minHeight: line ? 64 : 56,
        gap: 13,
        paddingHorizontal: 14,
        paddingVertical: 6,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: marked ? theme.band : undefined,
      }}
    >
      <View style={soon && { opacity: 0.45 }}>
        <SettingTile glyph={glyph} color={soon ? theme.muted : color} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T
          weight={500}
          numberOfLines={2}
          color={soon ? theme.muted : undefined}
        >
          {title}
        </T>
        {line && (
          <T size={15.5} color={theme.muted} numberOfLines={2}>
            {line}
          </T>
        )}
      </View>
      {soon ? (
        <SoonTag />
      ) : (
        <Toggle
          label={title}
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      )}
    </Pressable>
  )
}
