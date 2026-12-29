// Colours of Capi's emails (#678): hex, since mail apps read no CSS
// variables. The blue is the app's primary, oklch(0.54 0.2 264).

export const emailTokens = {
  primary: '#2f63e1',
  primaryFg: '#ffffff',

  /** The pale blue page around the card. */
  page: '#e8eefc',
  card: '#ffffff',
  /** The numbered circles of the steps. */
  chip: '#eaf0ff',

  // oklch(0.22 0.025 55): warm dark brown, the app's text colour
  foreground: '#1e1813',
  mutedFg: '#7a6e68',
  /** The line under the card, on the blue page. */
  footFg: '#6b7590',

  /** Apple Mail in dark mode (prefers-color-scheme). */
  dark: {
    page: '#0c1426',
    card: '#161d2e',
    chip: '#24304a',
    chipFg: '#c9d6ff',
    foreground: '#f2f4f8',
    mutedFg: '#a3acbd',
  },
} as const

/** The invitation: white, so the phone and its cards stand out (#1666). */
export const invitationTokens = {
  page: '#ffffff',
  foreground: '#14161c',
  mutedFg: '#565d70',
  /** « Créer mon compte », beside « Installer l'app ». */
  pale: '#e3ebfd',
  paleFg: '#2352c9',
} as const
