import type { Logger, OnModuleDestroy } from '@nestjs/common'
import { msUntilNextClose } from '#/common/paris-time'
import { MINUTE_MS } from '../durations'

/** A minute job starts a second into the minute. */
const MINUTE_JOB_OFFSET_MS = 1_000

/** Milliseconds from `now` to one second into the next minute. */
export function msUntilNextMinute(now: number = Date.now()): number {
  return MINUTE_MS - (now % MINUTE_MS) + MINUTE_JOB_OFFSET_MS
}

/** Milliseconds to the next run of a daily job, `minutes` after midnight. */
export function msUntilDailyRun(minutes: number): number {
  return msUntilNextClose(new Date(), minutes)
}

/**
 * The timer of a background job, started by `main.ts` only (never in specs):
 * a first run `firstDelayMs()` after `start()`, then one every
 * `nextDelayMs()`. A failed run logs the error's name only (never its
 * message, which may hold bound values) and never stops the timer; the timer
 * never keeps the process alive, and stops with the module.
 */
export abstract class TimerJob implements OnModuleDestroy {
  protected abstract readonly logger: Logger
  /** Words of the warning when a run fails (« Fuel month ends »). */
  protected abstract readonly runName: string
  private timer: NodeJS.Timeout | null = null
  private started = false

  /** One run; specs call it directly. */
  abstract run(): Promise<unknown>

  /** Delay before the first run, after the server started. */
  protected abstract firstDelayMs(): number

  /** Delay from the end of a run to the next one. */
  protected abstract nextDelayMs(): number

  start(): void {
    if (this.started) return
    this.started = true
    this.schedule(this.firstDelayMs())
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.started = false
  }

  private schedule(delayMs: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.tick(), delayMs)
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    try {
      await this.run()
    } catch (error) {
      this.logger.warn(`${this.runName} run failed (${(error as Error).name})`)
    }
    if (this.started) this.schedule(this.nextDelayMs())
  }
}
