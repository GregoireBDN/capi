import { SPOKEN } from '@capi/shared/dictation'

/**
 * The browser's own dictation, **on the computer only**: the sound never
 * leaves it. A browser that would send it to a server (Chrome without
 * `processLocally`) is as good as one without it. So is Safari: it listens on
 * the Mac when it can and through Apple when it cannot, and tells no page which
 * (read in WebKit's `WebSpeechRecognizerTask.mm`, 2027-01-01).
 *
 * The part of the Web Speech API used here, that TypeScript does not know.
 */
export type SpeechReady =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable'

export interface Listening {
  lang: string
  interimResults: boolean
  processLocally: boolean
  onresult: ((event: { results: HeardWords }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

/** Every stretch heard so far, each with its likeliest words first. */
export type HeardWords = ArrayLike<ArrayLike<{ transcript: string }>>

interface OnThisComputer {
  langs: string[]
  processLocally: true
}

export interface Speech {
  new (): Listening
  available: (what: OnThisComputer) => Promise<SpeechReady>
  install: (what: OnThisComputer) => Promise<boolean>
}

const WHAT: OnThisComputer = { langs: [SPOKEN], processLocally: true }

interface BrowserKind {
  mobile: boolean
  brands: { brand: string }[]
}

/**
 * Chrome itself, on a computer. Others built on it carry the same calls with
 * nothing behind them: only asking whether French is ready can close the tab
 * (seen on Chromium's headless shell), so they are never asked.
 */
function isChromeOnComputer(): boolean {
  const { userAgentData } = navigator as { userAgentData?: BrowserKind }
  if (!userAgentData || userAgentData.mobile) return false
  return userAgentData.brands.some(({ brand }) => brand === 'Google Chrome')
}

/** Null when the browser only knows how to send the sound away. */
function browserSpeech(): Speech | null {
  if (!isChromeOnComputer()) return null
  const speech = (window as { SpeechRecognition?: Partial<Speech> })
    .SpeechRecognition
  return speech?.available && speech.install ? (speech as Speech) : null
}

/** Whether French can be understood here, once its voice is downloaded. */
export async function speechReady(): Promise<SpeechReady> {
  try {
    return (await browserSpeech()?.available(WHAT)) ?? 'unavailable'
  } catch {
    return 'unavailable'
  }
}

/** Downloads the French voice (about 60 MB, once); false when it failed. */
export async function installSpeech(): Promise<boolean> {
  try {
    return (await browserSpeech()?.install(WHAT)) ?? false
  } catch {
    return false
  }
}

/** One question to hear: it ends by itself at the first silence. */
export function newListening(): Listening | null {
  const Speech = browserSpeech()
  if (!Speech) return null
  const listening = new Speech()
  listening.lang = SPOKEN
  listening.interimResults = true
  listening.processLocally = true
  return listening
}

export const heardWords = (results: HeardWords): string[] =>
  Array.from(results, (stretch) => stretch[0].transcript)
