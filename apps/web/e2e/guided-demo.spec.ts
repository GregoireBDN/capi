import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { AUDIT_STORAGE } from './mobile-layout.setup'

/**
 * The guided demo's finger and mouse land on what they touch (the owner,
 * 2027-01-01: on a computer they fell beside every window that opens).
 * jsdom has no layout, so it runs with the phone layout audit
 * (`playwright.mobile.config.ts`), on a phone and on a computer, the whole
 * demo played at once by a clock of its own.
 */
test.skip(!process.env['MOBILE_AUDIT_EMAIL'], 'no demo account given')
test.use({ storageState: AUDIT_STORAGE })

// Its own bucket of the API's per-IP rate limit, as each test of the audit.
test.beforeEach(({ context }, { workerIndex }) =>
  context.setExtraHTTPHeaders({
    'X-Forwarded-For': `198.19.0.${workerIndex % 256}`,
  }),
)
test.describe.configure({ timeout: 90_000 })

/** Each touch: what it is for, and how far the pointer is from its middle. */
interface Touch {
  on: string
  inside: boolean
  off: [number, number]
}

/**
 * Lets the page draw what the clock has just set off: in one go, the clock
 * outruns a slow page, and the gestures not drawn yet are never seen.
 */
const drawn = (page: Page) =>
  page.evaluate(async () => {
    for (let turn = 0; turn < 5; turn++)
      await new Promise<void>((done) => {
        const { port1, port2 } = new MessageChannel()
        port1.onmessage = () => done()
        port2.postMessage(0)
      })
  })

/** Plays the demo from its first gesture to its end, without a hand. */
async function touches(page: Page): Promise<Touch[]> {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install()
  await page.goto('/demo')
  await page.locator('[data-demo]').first().waitFor()
  await page.evaluate(() => {
    const seen: Touch[] = []
    Object.assign(window, { seen })
    new MutationObserver(() => {
      const spot = document.querySelector<HTMLElement>('[data-pressed]')
      const tip = document.querySelector('.demo-way .demo-way')
      if (!spot || !tip) return
      const box = spot.getBoundingClientRect()
      const { x, y } = tip.getBoundingClientRect()
      const on = spot.dataset['demo'] ?? ''
      if (seen.at(-1)?.on === on && on !== 'send') return
      seen.push({
        on,
        inside:
          x >= box.left && x <= box.right && y >= box.top && y <= box.bottom,
        off: [
          Math.round(x - box.left - box.width / 2),
          Math.round(y - box.top - box.height / 2),
        ],
      })
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['data-pressed'],
    })
  })
  await page.getByRole('button', { name: /^Donne ton relevé/ }).click()
  const end = page.getByRole('heading', { name: 'À toi' })
  for (let ms = 0; ms < 120_000 && !(await end.isVisible()); ms += 100) {
    await drawn(page)
    await page.clock.runFor(100)
  }
  await expect(end).toBeVisible()
  return page.evaluate(() => (window as unknown as { seen: Touch[] }).seen)
}

const beside = (all: Touch[]) => all.filter(({ inside }) => !inside)

test('the finger lands on what it touches', async ({ page }) => {
  const all = await touches(page)
  expect(beside(all)).toEqual([])
  expect(new Set(all.map(({ on }) => on)).size).toBeGreaterThanOrEqual(14)
})

test.describe('on a computer', () => {
  test.use({
    viewport: { width: 1280, height: 720 },
    isMobile: false,
    hasTouch: false,
  })
  test('the mouse lands on what it touches', async ({ page }) => {
    const all = await touches(page)
    expect(beside(all)).toEqual([])
    expect(new Set(all.map(({ on }) => on)).size).toBeGreaterThanOrEqual(12)
  })
})
