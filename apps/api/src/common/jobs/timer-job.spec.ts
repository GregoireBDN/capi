import { Logger } from '@nestjs/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { msUntilNextMinute, TimerJob } from './timer-job'

class CountingJob extends TimerJob {
  protected readonly logger = new Logger('CountingJob')
  protected readonly runName = 'Counting'
  runs = 0
  fail = false

  run(): Promise<number> {
    this.runs++
    return this.fail
      ? Promise.reject(new TypeError('secret 12,34 €'))
      : Promise.resolve(this.runs)
  }

  protected firstDelayMs(): number {
    return 100
  }

  protected nextDelayMs(): number {
    return 1_000
  }
}

describe('TimerJob', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('runs after the first delay, then every next delay, once started', async () => {
    const job = new CountingJob()
    job.start()
    job.start()
    await vi.advanceTimersByTimeAsync(99)
    expect(job.runs).toBe(0)
    await vi.advanceTimersByTimeAsync(1)
    expect(job.runs).toBe(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(job.runs).toBe(2)
    job.onModuleDestroy()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(job.runs).toBe(2)
  })

  it('keeps going after a failed run, logging the error name only', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    const job = new CountingJob()
    job.fail = true
    job.start()
    await vi.advanceTimersByTimeAsync(100)
    expect(warn).toHaveBeenCalledWith('Counting run failed (TypeError)')
    await vi.advanceTimersByTimeAsync(1_000)
    expect(job.runs).toBe(2)
    job.onModuleDestroy()
    warn.mockRestore()
  })

  it('aims one second into the next minute', () => {
    expect(msUntilNextMinute(120_000)).toBe(61_000)
    expect(msUntilNextMinute(150_000)).toBe(31_000)
  })
})
