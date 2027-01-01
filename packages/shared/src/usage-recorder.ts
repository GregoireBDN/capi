/**
 * What a tester's device counts between two sends (#1523), the same in the
 * web app and the phone app, which only tell it what happens and send what
 * it gives. It holds names from closed lists and seconds, nothing else; the
 * device keeps the week's names, so a page counts once a week.
 */
import { currentDay } from './calendar'
import {
  causeOfErrorScreen,
  USAGE_MAX_BLOCKAGES,
  USAGE_MAX_SECONDS,
  usageOf,
  usageScreenOf,
} from './usage'
import type {
  UsageAnswer,
  UsageBlockage,
  UsageCause,
  UsageGesture,
  UsagePlatform,
  UsageScreen,
} from './usage'
import type { WelcomeStep } from './welcome'

/** After this long without a touch, a key or a scroll, nobody is there. */
export const USAGE_IDLE_MS = 120_000
/** How often the apps send. */
export const USAGE_SEND_MS = 60_000
/** Beyond this, what could not be sent is let go. */
const MAX_WAITING_SECONDS = 3_600

const DAY_MS = 86_400_000
const SECOND_MS = 1_000

/** One send, as `POST /api/usage` takes it. */
export interface UsageBatch {
  platform: UsagePlatform
  seconds: number
  screens: UsageScreen[]
  gestures: UsageGesture[]
  blockages: UsageBlockage[]
}

/** Where the device keeps the names already counted this week. */
export interface UsageStore {
  read: () => string | null
  write: (value: string) => void
}

const WELCOME_CAUSES: Readonly<Record<WelcomeStep, UsageCause>> = {
  demo: 'at_ways',
  ways: 'at_ways',
  guide: 'at_guide',
  bank: 'at_bank',
  accounts: 'at_accounts',
  // « Tu as » follows « Ton mois », under the same name.
  worth: 'at_month',
  name: 'at_accounts',
  another: 'at_accounts',
  balance: 'at_balance',
  reading: 'at_reading',
  month: 'at_month',
  needs: 'at_needs',
  // « Demande à ton IA » follows it, under the same name.
  assistant: 'at_needs',
  connect: 'at_needs',
  key: 'at_code',
}

/** The welcome closed before its end, on one of its screens. */
export const welcomeLeftAt = (step: WelcomeStep): UsageBlockage => ({
  block: 'welcome_left',
  screen: 'welcome',
  cause: WELCOME_CAUSES[step],
})

/** The Monday of the week of `now`, in Paris. */
export function usageWeek(now: Date): string {
  const day = new Date(`${currentDay(now)}T00:00:00.000Z`)
  const sinceMonday = (day.getUTCDay() + 6) % 7
  return new Date(day.getTime() - sinceMonday * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

function readNames(store: UsageStore, week: string): Set<string> {
  try {
    const kept = JSON.parse(store.read() ?? 'null') as {
      week?: unknown
      names?: unknown
    } | null
    if (kept?.week === week && Array.isArray(kept.names))
      return new Set(kept.names.filter((name) => typeof name === 'string'))
  } catch {
    // Unreadable: the week starts again.
  }
  return new Set()
}

export class UsageRecorder {
  private readonly store: UsageStore
  private readonly now: () => number
  private week = ''
  /** Counted this week, sent or about to be. */
  private names = new Set<string>()
  private screens: UsageScreen[] = []
  private gestures: UsageGesture[] = []
  private blockages: UsageBlockage[] = []
  private waitingMs = 0
  /** Since when the time is counted, null while Capi is behind. */
  private since: number | null = null
  private touchedAt = 0
  private screen: UsageScreen | null = null

  constructor(store: UsageStore, now: () => number = Date.now) {
    this.store = store
    this.now = now
  }

  /** Capi comes to the front. */
  resume(): void {
    this.since = this.now()
    this.touchedAt = this.since
  }

  /** Capi goes behind, or closes. */
  pause(): void {
    this.count()
    this.since = null
  }

  /** Someone is there: a touch, a key, a scroll. */
  touched(): void {
    this.count()
    this.touchedAt = this.now()
  }

  /** A page is shown. */
  show(path: string): void {
    this.touched()
    const screen = usageScreenOf(path)
    this.screen = screen
    if (screen && this.firstThisWeek(`screen:${screen}`))
      this.screens.push(screen)
  }

  /** The API answered a call. */
  answered(answer: Omit<UsageAnswer, 'screen'>): void {
    const found = usageOf({ ...answer, screen: this.screen ?? 'home' })
    if (!found) return
    if ('blockage' in found) return this.blocked(found.blockage)
    if (this.firstThisWeek(`gesture:${found.gesture}`))
      this.gestures.push(found.gesture)
  }

  /** A page ends on its error screen. */
  failed(kind: string): void {
    const cause = causeOfErrorScreen(kind)
    if (cause && this.screen)
      this.blocked({ block: 'page_failed', screen: this.screen, cause })
  }

  blocked(blockage: UsageBlockage): void {
    if (this.blockages.length < USAGE_MAX_BLOCKAGES)
      this.blockages.push(blockage)
  }

  /** What to send now, taken out; null when there is nothing. */
  take(platform: UsagePlatform): UsageBatch | null {
    this.count()
    const seconds = Math.min(
      Math.floor(this.waitingMs / SECOND_MS),
      USAGE_MAX_SECONDS,
    )
    const { screens, gestures, blockages } = this
    if (seconds + screens.length + gestures.length + blockages.length === 0)
      return null
    this.waitingMs -= seconds * SECOND_MS
    this.screens = []
    this.gestures = []
    this.blockages = []
    return { platform, seconds, screens, gestures, blockages }
  }

  /** The send worked: the device remembers this week's names. */
  sent(): void {
    this.store.write(
      JSON.stringify({ week: this.week, names: [...this.names] }),
    )
  }

  /** The send failed: it goes with the next one. */
  giveBack(batch: UsageBatch): void {
    this.waitingMs += batch.seconds * SECOND_MS
    this.screens.unshift(...batch.screens)
    this.gestures.unshift(...batch.gestures)
    this.blockages = [...batch.blockages, ...this.blockages].slice(
      0,
      USAGE_MAX_BLOCKAGES,
    )
  }

  private firstThisWeek(name: string): boolean {
    const week = usageWeek(new Date(this.now()))
    if (week !== this.week) {
      this.week = week
      this.names = readNames(this.store, week)
    }
    if (this.names.has(name)) return false
    this.names.add(name)
    return true
  }

  /** Adds the time up to now, or to when they were last there. */
  private count(): void {
    if (this.since === null) return
    const until = Math.min(this.now(), this.touchedAt + USAGE_IDLE_MS)
    if (until > this.since) {
      this.waitingMs = Math.min(
        this.waitingMs + until - this.since,
        MAX_WAITING_SECONDS * SECOND_MS,
      )
    }
    this.since = this.now()
  }
}
