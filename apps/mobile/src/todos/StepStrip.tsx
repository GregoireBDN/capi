import type { StepState } from '@capi/shared/todo-run'
import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

export interface StripStep {
  key: string
  state: StepState
  /** Unknown once done: only its tick is drawn. */
  title?: string
  icon?: LucideIcon
}

/** A disc, the one in front, the halo around it, and what parts them. */
const SIZES = { disc: 52, now: 66, halo: 5, gap: 12 }
/** On a small phone. */
const SMALL = { disc: 44, now: 56, halo: 5, gap: 10 }
/** The page's own margin, which the row runs over. */
const EDGE = 20

/**
 * The day's tasks as round icons (#1868, the owner's choice): the one in
 * front bigger and blue, those done ticked, any other a tap away. They share
 * the width while they fit, else the row scrolls. The web's `StepStrip`.
 */
export function StepStrip({
  steps,
  onGo,
}: {
  steps: readonly StripStep[]
  onGo: (key: string) => void
}) {
  const { width } = useWindowDimensions()
  const row = useRef<ComponentRef<typeof ScrollView>>(null)
  const [first] = useState({ current: true })
  const sizes = width < 360 ? SMALL : SIZES
  const at = steps.findIndex(({ state }) => state === 'now')
  useEffect(() => {
    const middle = at * (sizes.disc + sizes.gap) + EDGE + sizes.now / 2
    row.current?.scrollTo({
      x: Math.max(0, middle - width / 2),
      animated: !first.current,
    })
    first.current = false
  }, [at, first, sizes, width])
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Étapes"
      style={{ marginHorizontal: -EDGE, flexGrow: 0 }}
      contentContainerStyle={{
        flexGrow: 1,
        height: sizes.now + 2 * sizes.halo + 4,
        paddingHorizontal: EDGE,
        gap: sizes.gap,
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      {steps.map((step) => (
        <StepIcon key={step.key} step={step} sizes={sizes} onGo={onGo} />
      ))}
    </ScrollView>
  )
}

function StepIcon({
  step: { key, state, title, icon: Icon },
  sizes,
  onGo,
}: {
  step: StripStep
  sizes: typeof SIZES
  onGo: (key: string) => void
}) {
  const theme = useTheme()
  const now = state === 'now'
  const size = now ? sizes.now : sizes.disc
  const round = {
    width: size,
    height: size,
    borderRadius: size / 2,
    alignItems: 'center',
    justifyContent: 'center',
  } as const
  if (state === 'done' || !Icon)
    return (
      <View
        accessible
        accessibilityLabel="Étape faite"
        style={{
          ...round,
          backgroundColor: mix(theme.primary, theme.background, 0.14),
        }}
      >
        <Check size={size * 0.48} strokeWidth={3} color={theme.primary} />
      </View>
    )
  return (
    <Press
      accessibilityLabel={title}
      accessibilityState={{ selected: now }}
      onPress={() => {
        haptic.choice()
        onGo(key)
      }}
      style={{
        ...round,
        backgroundColor: now ? theme.primary : theme.card,
        boxShadow: now
          ? `0 0 0 ${sizes.halo}px ${mix(theme.primary, theme.background, 0.24)}`
          : theme.shadow,
      }}
    >
      <Icon
        size={size * 0.47}
        strokeWidth={2}
        color={now ? theme.onPrimary : theme.primary}
      />
    </Press>
  )
}
