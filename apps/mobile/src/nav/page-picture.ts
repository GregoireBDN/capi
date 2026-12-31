import { namesIn } from '@capi/shared/covered-text'
import { router } from 'expo-router'
import { captureScreen, releaseCapture } from 'react-native-view-shot'
import { cover, heldNames } from '#/lib/covering'
import { queryClient } from '#/lib/queries'
import { toast } from '#/ui/Toast'

/**
 * A tester's picture of the screen (#1687): the app covers itself for a
 * moment, amounts and names (`lib/covering.ts`), the phone takes the picture,
 * and « Un retour » opens with it. It stays on the phone, in a file of the
 * app's cache deleted with the panel, until « Envoyer ».
 */
export interface PagePicture {
  /** Null when the phone could not: the words then go alone. */
  uri: string | null
  /** The page it shows. */
  path: string
}

let taken: PagePicture = { uri: null, path: '/' }
let taking = false
/** Since when the screen is covered, by a finger still pulling included. */
let covered: number | null = null

/** The covered screen is drawn, and the last bubble has left. */
const COVERED_MS = 260
/** The picture has come over the screen: it shows its amounts again unseen. */
const OPENED_MS = 600
/** The testers' tab takes this long to leave the screen, and is drawn away. */
export const ASIDE_MS = 100
const AWAY_MS = ASIDE_MS + 25

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

/** The testers' tab leaves the screen, which has its picture taken. */
let stepAside: () => void = () => undefined
export function onStepAside(leave: () => void): void {
  stepAside = leave
}

/** Covers the screen: as soon as the tab is pulled enough to open. */
export function getReady(): void {
  if (covered !== null) return
  covered = Date.now()
  toast(null)
  const answers = queryClient
    .getQueryCache()
    .getAll()
    .map((query): unknown => query.state.data)
  cover(namesIn([...answers, ...heldNames()]))
}

/** The tab went back without opening: the amounts are there again. */
export function standDown(): void {
  if (taking) return
  covered = null
  cover(null)
}

async function coveredScreen(): Promise<string | null> {
  getReady()
  stepAside()
  const since = Date.now() - (covered ?? 0)
  await pause(Math.max(AWAY_MS, COVERED_MS - since))
  try {
    return await captureScreen({ format: 'png', result: 'tmpfile' })
  } catch {
    return null
  }
}

/**
 * Takes the picture of the page at `path`, with the panel open over it if
 * any, then opens « Un retour » over them. The screen stays covered until
 * then: its amounts would blink between the two.
 */
export async function tellAbout(path: string): Promise<void> {
  if (taking) return
  taking = true
  try {
    taken = { uri: await coveredScreen(), path }
    router.push('/retour')
    await pause(OPENED_MS)
  } finally {
    taking = false
    standDown()
  }
}

export const takenPicture = () => taken

/** The picture's file, no longer needed. */
export function forgetPicture(uri: string | null): void {
  if (uri) releaseCapture(uri)
}
