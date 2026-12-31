// Colours of Capi's emails (#678): hex, since mail apps read no CSS
// variables. The blue is the app's primary, oklch(0.54 0.2 264).

export const emailTokens = {
  primary: '#2f63e1',
  primaryFg: '#ffffff',

  /** White, so the phone and its cards stand out (#1666). */
  page: '#ffffff',
  foreground: '#14161c',
  mutedFg: '#565d70',
  /** The second of two buttons. */
  pale: '#e3ebfd',
  paleFg: '#2352c9',
  /** What is only read: the lines of a notice, « L'app arrive bientôt ». */
  quiet: '#f1f4fb',

  /** Apple Mail in dark mode (prefers-color-scheme). */
  dark: {
    page: '#0c1426',
    foreground: '#f2f4f8',
    mutedFg: '#a3acbd',
    accent: '#8fb0ff',
    quiet: '#1a2338',
  },
} as const
