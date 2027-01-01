import { createContext, useContext } from 'react'
import { mix, QUIET_ON_BLUE, useTheme } from '#/lib/theme'

/** Whether the screen is in the action colour; « Ton mois » is not. */
export const BlueContext = createContext(true)

/**
 * What is written straight on a welcome screen (the owner's « Plein bleu »,
 * 2026-12-27): on the blue, the action key's own text colour and paler
 * mixes of it; on the pale page, the usual ones. Cards keep the theme's.
 */
export function useInk() {
  const theme = useTheme()
  const blue = useContext(BlueContext)
  if (!blue) {
    return {
      blue,
      page: theme.background,
      text: theme.foreground,
      soft: theme.muted,
      track: theme.track,
      veil: theme.control,
      circle: mix(theme.primary, theme.background, 0.07),
    }
  }
  const on = (share: number) => mix(theme.onPrimary, theme.primary, share)
  return {
    blue,
    page: theme.primary,
    text: theme.onPrimary,
    soft: on(QUIET_ON_BLUE),
    track: on(0.3),
    veil: on(0.16),
    circle: on(0.08),
  }
}
