import { createContext, useContext } from 'react'
import { useColorScheme } from 'react-native'
import { colors } from './tokens'

/** What the content sits on: it decides the colour of what is laid on it. */
/**
 * `blue`: a whole screen in the action colour (the signed-out screens, the
 * owner's « Tout bleu », 2026-12-30).
 */
export type Surface = 'page' | 'panel' | 'panelCard' | 'blue'
export const SurfaceContext = createContext<Surface>('page')

type Tokens = typeof colors.light

/** The share of white in a quiet text on the blue: under it, less than 4.5:1. */
export const QUIET_ON_BLUE = 0.94

/**
 * The colours of a theme by what they are for, from the tokens of DESIGN.md.
 * Only the shadows and the amber of a hurried budget are written here:
 * DESIGN.md gives them in words.
 */
function themeOf(c: Tokens, dark: boolean) {
  return {
    dark,
    background: c.background,
    foreground: c.foreground,
    primary: c.primary,
    /** The primary gone deep: the third shade of one hue. */
    primaryDeep: deep(c.primary),
    onPrimary: c.primaryForeground,
    /** The primary at 9 %: a pill. */
    band: c.monthBand,
    card: c.card,
    panel: c.panel,
    panelCard: c.panelCard,
    panelMuted: c.panelMutedForeground,
    /** Secondary text. */
    muted: c.mutedForeground,
    /** The empty part of a bar; on graphite the grey would not be seen. */
    track: dark ? c.border : c.muted,
    fill: c.glassFill,
    /** A quiet key or a tile not chosen. */
    control: c.glassFill,
    skeleton: c.muted,
    destructive: c.destructive,
    warning: c.warning,
    onWarning: c.warningForeground,
    good: c.chartDeltaGood,
    /** The ✓ disc of a toast. */
    done: c.done,
    onDone: c.doneForeground,
    onDestructive: c.destructiveForeground,
    bad: c.chartDeltaBad,
    over: c.chartOver,
    target: c.chartTarget,
    amber: dark ? '#fcd34d' : '#b45309',
    income: c.chartIncome,
    expense: c.chartExpense,
    savings: c.chartSavings,
    chart1: c.chart1,
    chart2: c.chart2,
    chart3: c.chart3,
    chart4: c.chart4,
    chart5: c.chart5,
    chart6: c.chart6,
    chart7: c.chart7,
    chart8: c.chart8,
    /** « Autres » in a split, what has no colour of its own. */
    chartOther: c.chartOther,
    onChart: dark ? c.background : c.foreground,
    /** A whole tile of colour under big narrow words (« La mosaïque »). */
    posterOrange: c.posterOrange,
    posterYellow: c.posterYellow,
    posterViolet: c.posterViolet,
    posterBlue: c.posterBlue,
    posterGreen: c.posterGreen,
    posterPink: c.posterPink,
    posterForeground: c.posterForeground,
    posterInk: c.posterInk,
    /** A page's header once folded: its ground, its round keys on it. */
    head: c.pageHead,
    headKey: c.pageHeadKey,
    headShade: c.pageHeadShade,
    shadow: dark
      ? '0 10px 24px -14px #000000cc'
      : '0 1px 2px #0f172a0d, 0 8px 20px -14px #0f172a40',
    /** Of those keys: closer than a card's, to stand out on that ground. */
    keyShadow: dark
      ? 'inset 0 1px 0 #ffffff0d, 0 3px 8px -4px #000000aa'
      : '0 1px 3px #0f172a24, 0 3px 8px -4px #0f172a40',
    floating: dark
      ? '0 0 0 1px #ffffff14, 0 16px 40px -12px #000000b3'
      : '0 16px 40px -12px #0f172a4d',
  }
}

export type Theme = ReturnType<typeof themeOf>
/** The names of a theme's colours. */
export type Tone = Exclude<
  keyof Theme,
  'dark' | 'shadow' | 'keyShadow' | 'floating'
>

/** The same names on a panel: its own white cards and greys (#1251). */
function onPanel(theme: Theme, c: Tokens): Theme {
  return {
    ...theme,
    background: c.panel,
    card: c.panelCard,
    muted: c.panelMutedForeground,
    track: c.panelMuted,
    skeleton: c.panelMuted,
    control: c.panelCard,
  }
}

/**
 * The same names straight on the action colour, as the web's
 * `.welcome-blue`: the key turns white with blue text, a quiet text a paler
 * white, a field a pale veil. What is refused is said in the type's colour:
 * red cannot be read on blue.
 */
function onBlue(theme: Theme): Theme {
  const on = (share: number) => mix(theme.onPrimary, theme.primary, share)
  return {
    ...theme,
    background: theme.primary,
    foreground: theme.onPrimary,
    primary: theme.onPrimary,
    onPrimary: theme.primary,
    panel: theme.primary,
    muted: on(QUIET_ON_BLUE),
    track: on(0.3),
    skeleton: on(0.24),
    fill: on(0.16),
    control: on(0.16),
    destructive: theme.onPrimary,
    onDestructive: theme.primary,
  }
}

function surfacesOf(c: Tokens, dark: boolean): Record<Surface, Theme> {
  const page = themeOf(c, dark)
  const panel = onPanel(page, c)
  return {
    page,
    panel,
    panelCard: { ...panel, control: page.fill },
    blue: onBlue(page),
  }
}

const light = surfacesOf(colors.light, false)
const dark = surfacesOf(colors.dark, true)

/** A picture made to be sent: always light, whatever the phone's theme. */
export const PAPER: Theme = light.page

/** The colours where it is called: a panel gives its own by the same names. */
export function useTheme(): Theme {
  const surface = useContext(SurfaceContext)
  return (useColorScheme() === 'dark' ? dark : light)[surface]
}

// Declared as a function: the themes above mix colours as the file loads.
function channels(hex: string) {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
}

/** `share` (0 to 1) of `color` in `base`, both `#rrggbb`. */
export function mix(color: string, base: string, share: number): string {
  const under = channels(base)
  return `#${channels(color)
    .map((value, i) => Math.round(value * share + under[i] * (1 - share)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`
}

/** A category's colour as an icon: lighter on dark, darker on light. */
export const ink = (color: string, theme: Theme) =>
  theme.dark ? mix(color, '#ffffff', 0.8) : mix(color, '#000000', 0.88)

/**
 * How much of a colour is left in what is not there yet, or not over: to
 * come, held, free, the month under way. Never stripes (#1726).
 */
export const PALE = 0.35

/** The pale disc or fill of a colour. */
export const pale = (color: string, base: string, theme: Theme) =>
  mix(color, base, theme.dark ? 0.24 : 0.16)

/** A colour gone deep: the third shade of one hue (#1762), the web's `deep`. */
export function deep(color: string): string {
  return mix(color, '#000000', 0.7)
}

/** A colour at night, what was lost (#2006): the web's `night`. */
export const night = (color: string) => mix(color, '#000000', 0.45)

const linear = (channel: number) =>
  channel <= 10 ? channel / 3295 : ((channel / 255 + 0.055) / 1.055) ** 2.4

/** The contrast white needs on it, for a few big words. */
const WHITE_FROM = 2.8

/** White on a colour that can carry it, dark ink on amber and pink. */
export function textOn(color: string, theme: Theme): string {
  const [r, g, b] = channels(color).map(linear)
  const bright = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (bright + 0.05) >= WHITE_FROM ? '#ffffff' : theme.onChart
}
