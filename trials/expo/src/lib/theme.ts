import { useColorScheme } from 'react-native'

/** The tokens of DESIGN.md the trial uses (direction E, light and dark). */
const light = {
  dark: false,
  background: '#eef1f6',
  foreground: '#14161c',
  primary: '#2f63e1',
  onPrimary: '#f8f8f8',
  card: '#ffffff',
  panel: '#e6eefe',
  panelCard: '#ffffff',
  panelMuted: '#565d70',
  muted: '#646a7a',
  fill: '#14161c0d',
  skeleton: '#e2e5ea',
  destructive: '#bd3748',
  good: '#006300',
  bad: '#5d6373',
  over: '#d98a2b',
  amber: '#b45309',
  income: '#1baf7a',
  expense: '#eb6834',
  chart1: '#2a78d6',
  chart2: '#eb6834',
  chart3: '#1baf7a',
  chart4: '#eda100',
  chart5: '#e87ba4',
  chart6: '#008300',
  chart7: '#6250d6',
  chart8: '#e34948',
  onChart: '#14161c',
  shadow: '0 1px 2px #0f172a0d, 0 8px 20px -14px #0f172a40',
  floating: '0 16px 40px -12px #0f172a4d',
}

export type Theme = { [K in keyof typeof light]: (typeof light)[K] }
type Colors = {
  [K in keyof Theme as Theme[K] extends string ? K : never]: string
}

const dark: Colors & { dark: boolean } = {
  ...light,
  dark: true,
  background: '#0b0d14',
  foreground: '#eef0f5',
  primary: '#5b8cff',
  onPrimary: '#0b0d14',
  card: '#171a26',
  panel: '#121a33',
  panelCard: '#1f2949',
  panelMuted: '#a6aec5',
  muted: '#9096a8',
  fill: '#eef0f512',
  skeleton: '#1d1f27',
  destructive: '#ff6367',
  good: '#3fbf6a',
  bad: '#b9bfcc',
  over: '#e0973a',
  amber: '#fcd34d',
  income: '#199e70',
  expense: '#d95926',
  chart1: '#3987e5',
  chart2: '#d95926',
  chart3: '#199e70',
  chart4: '#c98500',
  chart5: '#d55181',
  chart7: '#9085e9',
  chart8: '#e66767',
  onChart: '#0b0d14',
  shadow: '0 10px 24px -14px #000000cc',
  floating: '0 0 0 1px #ffffff14, 0 16px 40px -12px #000000b3',
}

export function useTheme(): Theme {
  return (useColorScheme() === 'dark' ? dark : light) as Theme
}

const channels = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))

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

/** The pale disc or fill of a colour (`flat-fill`). */
export const pale = (color: string, base: string, theme: Theme) =>
  mix(color, base, theme.dark ? 0.24 : 0.16)
