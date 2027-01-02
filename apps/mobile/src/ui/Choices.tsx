import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ink, pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Amount } from './Amount'
import { Disc } from './Disc'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

export interface Choice<TValue extends string> {
  value: TValue
  label: string
  icon?: LucideIcon
  /** Its colour; the primary without one. */
  color?: string
  disabled?: boolean
}

interface ChoicesProps<TValue extends string, TChoice extends Choice<TValue>> {
  options: readonly TChoice[]
  /** Null before a first choice. */
  value: TValue | null
  onChange: (value: TValue) => void
}

/** Tapping the chosen one again changes nothing, and stays silent. */
function choose<TValue extends string>(
  {
    value,
    onChange,
  }: Pick<ChoicesProps<TValue, Choice<TValue>>, 'value' | 'onChange'>,
  next: TValue,
) {
  if (next === value) return
  haptic.choice()
  onChange(next)
}

/** One among a few: equal tiles, an icon over a short name. */
export function ChoiceTiles<TValue extends string>({
  options,
  value,
  onChange,
  columns = options.length,
  missing = false,
}: ChoicesProps<TValue, Choice<TValue>> & {
  /** Tiles a line; all on one without it. */
  columns?: number
  /** A choice that is required and lacks: red edges. */
  missing?: boolean
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -4 }}
    >
      {options.map(({ value: own, label, icon: Icon, color, disabled }) => {
        const chosen = own === value
        const tone = color ?? theme.primary
        const text = chosen ? ink(tone, theme) : theme.muted
        return (
          <View key={own} style={{ width: `${100 / columns}%`, padding: 4 }}>
            <Press
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen, disabled }}
              disabled={disabled}
              onPress={() => choose({ value, onChange }, own)}
              style={{
                flexGrow: 1,
                minHeight: Icon ? 72 : 48,
                borderRadius: radii.control,
                paddingHorizontal: 2,
                paddingVertical: 10,
                gap: 6,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: disabled ? 0.4 : 1,
                backgroundColor: chosen
                  ? pale(tone, theme.card, theme)
                  : theme.control,
                boxShadow: missing
                  ? `inset 0 0 0 2px ${theme.destructive}`
                  : undefined,
              }}
            >
              {Icon && <Icon size={24} color={text} />}
              <T
                size={16}
                maxFontSizeMultiplier={TIGHT_TEXT}
                weight={600}
                color={text}
                numberOfLines={2}
                style={{ textAlign: 'center' }}
              >
                {label}
              </T>
            </Press>
          </View>
        )
      })}
    </View>
  )
}

export interface ChoiceLine<TValue extends string> extends Choice<TValue> {
  /** One short line under the name. */
  note?: string
  /** Its disc is always full, not only once chosen: an account. */
  solid?: boolean
  /** Drawn on its disc in place of an icon: a line's ticker. */
  letters?: string
  /** Drawn in their place, as wide as asked: a title's logo. */
  picture?: (size: number) => ReactNode
  /** A figure on the right, while it is not chosen. */
  cents?: number | null
  /** A few words on the right, kept once chosen: « 8,25 € / mois ». */
  side?: string
}

/** One among several with longer names: a line each, the chosen one ticked. */
export function ChoiceRows<TValue extends string>({
  options,
  value,
  onChange,
}: ChoicesProps<TValue, ChoiceLine<TValue>>) {
  const theme = useTheme()
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 3 }}>
      {options.map(
        ({
          value: own,
          label,
          note,
          icon,
          letters,
          picture,
          color,
          solid = false,
          cents,
          side,
          disabled,
        }) => {
          const chosen = own === value
          return (
            <Press
              key={own}
              sink={0.98}
              accessibilityRole="radio"
              accessibilityState={{ checked: chosen, disabled }}
              disabled={disabled}
              onPress={() => choose({ value, onChange }, own)}
              style={{
                minHeight: 54,
                borderRadius: radii.control,
                paddingHorizontal: 11,
                paddingVertical: 8,
                gap: 14,
                flexDirection: 'row',
                alignItems: 'center',
                opacity: disabled ? 0.4 : 1,
                backgroundColor: chosen
                  ? pale(theme.primary, theme.card, theme)
                  : 'transparent',
              }}
            >
              {picture?.(36)}
              {(icon || letters) && (
                <Disc
                  icon={icon}
                  letters={letters}
                  color={color ?? theme.primary}
                  solid={solid || chosen}
                />
              )}
              <View style={{ flex: 1 }}>
                <T size={18} weight={chosen ? 600 : 400} numberOfLines={2}>
                  {label}
                </T>
                {note && (
                  <T size={15.5} color={theme.muted} numberOfLines={1}>
                    {note}
                  </T>
                )}
              </View>
              {side && (
                <T
                  size={15.5}
                  weight={chosen ? 600 : 400}
                  color={chosen ? undefined : theme.muted}
                  numberOfLines={1}
                  style={{ fontVariant: ['tabular-nums'] }}
                >
                  {side}
                </T>
              )}
              <RowEnd chosen={chosen} cents={cents} />
            </Press>
          )
        },
      )}
    </View>
  )
}

/** The end of a line: the tick once chosen, else its figure. */
function RowEnd({
  chosen,
  cents = null,
}: {
  chosen: boolean
  cents?: number | null
}) {
  if (chosen) return <Tick />
  if (cents === null) return null
  return (
    <Amount
      cents={cents}
      sign="negative"
      tone="muted"
      size={15.5}
      weight={400}
    />
  )
}

function Tick() {
  const theme = useTheme()
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.primary,
      }}
    >
      <Check size={16} color={theme.onPrimary} strokeWidth={3} />
    </View>
  )
}
