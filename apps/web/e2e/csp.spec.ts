import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/**
 * The Content-Security-Policy (#174, `src/lib/security-headers.ts`) must not
 * break the app: pages load, hydrate and navigate with no violation.
 *
 * Trusted Types violations (#846) are violations too, so a script sink fed a
 * plain string fails here. Violations are collected by a listener installed before any page script
 * (init scripts are not subject to the page's CSP). The signed-in part needs
 * an existing owner on the stack under test: set `E2E_EMAIL` and
 * `E2E_PASSWORD` (a throwaway database, never real data), else it is skipped.
 */
declare global {
  interface Window {
    __cspViolations: string[]
  }
}

async function collectViolations(page: Page) {
  await page.addInitScript(() => {
    window.__cspViolations = []
    document.addEventListener('securitypolicyviolation', (event) => {
      window.__cspViolations.push(
        `${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile}`,
      )
    })
  })
}

const violations = (page: Page) => page.evaluate(() => window.__cspViolations)

/** Every request the page sends to another origin (none since #845: the font
 * is self-hosted, so loading a page never tells a third party who visits). */
function collectThirdPartyRequests(page: Page, baseURL: string | undefined) {
  const origin = new URL(baseURL ?? 'http://localhost:3000').origin
  const requests: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.origin !== origin) {
      requests.push(url.origin)
    }
  })
  return requests
}

test('pages are sent with a CSP, frame protection and isolation headers', async ({
  page,
  baseURL,
}) => {
  await collectViolations(page)
  const thirdParty = collectThirdPartyRequests(page, baseURL)
  const response = await page.goto('/auth')
  const headers = response?.headers() ?? {}

  const policy = headers['content-security-policy'] ?? ''
  expect(policy).toContain("frame-ancestors 'none'")
  expect(policy).toContain("object-src 'none'")
  expect(policy).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/)
  // No third-party origin anywhere in the policy (#845).
  expect(policy).not.toMatch(/https?:\/\//)
  expect(headers['x-frame-options']).toBe('DENY')
  // Trusted Types (#846), outside `vite dev` (its devtools write innerHTML):
  // a violation of it is collected like any other below.
  if (!/connect-src[^;]*ws:/.test(policy)) {
    expect(policy).toContain("require-trusted-types-for 'script'")
    expect(policy).toContain('trusted-types capi')
  }

  // Cross-origin isolation and unused features denied, passkeys kept (#204).
  expect(headers['cross-origin-opener-policy']).toBe('same-origin')
  expect(headers['cross-origin-resource-policy']).toBe('same-origin')
  expect(headers['permissions-policy']).toContain('camera=()')
  expect(headers['permissions-policy']).toContain(
    'publickey-credentials-get=(self)',
  )

  // TanStack's inline scripts carry the header's nonce, read back on the client.
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1]
  await expect(page.locator('meta[property="csp-nonce"]')).toHaveAttribute(
    'content',
    nonce ?? 'missing',
  )

  // Hydrated: the client-side form reacts.
  await page.getByRole('button', { name: 'Mot de passe', exact: true }).click()
  await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click()
  await expect(
    page.getByRole('button', { name: 'Envoyer le lien' }),
  ).toBeVisible()
  expect(await violations(page)).toEqual([])
  expect(thirdParty).toEqual([])
})

test('signed-in pages load with no CSP violation', async ({
  page,
  baseURL,
}) => {
  const email = process.env['E2E_EMAIL']
  const password = process.env['E2E_PASSWORD']
  test.skip(!email || !password, 'E2E_EMAIL / E2E_PASSWORD not set')

  await collectViolations(page)
  const thirdParty = collectThirdPartyRequests(page, baseURL)
  await page.goto('/auth')
  await page.getByRole('button', { name: 'Mot de passe', exact: true }).click()
  await page.getByLabel('Email').fill(email ?? '')
  await page.getByLabel('Mot de passe', { exact: true }).fill(password ?? '')
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
  // Without a passkey yet, the offer to add one comes first.
  const later = page.getByRole('button', { name: 'Plus tard' })
  const home = page.getByRole('link', { name: 'Tableau de bord' })
  await expect(later.or(home).first()).toBeVisible()
  if (await later.isVisible()) await later.click()
  await expect(page).toHaveURL(/\/dashboard/)
  // Then the recovery key's sheet (#745), until one is saved.
  const recoveryLater = page
    .getByRole('dialog', { name: 'Clé de secours' })
    .getByRole('button', { name: 'Plus tard' })
  if (
    await recoveryLater
      .waitFor({ timeout: 3000 })
      .then(() => true)
      .catch(() => false)
  ) {
    await recoveryLater.click()
  }

  // The main pages, loaded one by one (the phone and desktop navigations
  // differ, #709).
  for (const path of ['/spending', '/budget', '/accounts', '/transactions']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
  expect(await violations(page)).toEqual([])
  expect(thirdParty).toEqual([])
})

test('the OAuth consent flow keeps its opener, static files stay same-origin', async ({
  request,
}) => {
  const consent = await request.get(
    `/auth?redirect=${encodeURIComponent('/oauth/authorize?client_id=c')}`,
  )
  expect(consent.headers()['cross-origin-opener-policy']).toBeUndefined()
  expect(consent.headers()['permissions-policy']).toContain('camera=()')

  for (const path of ['/manifest.json', '/offline.html']) {
    const response = await request.get(path)
    expect(response.headers()['cross-origin-resource-policy']).toBe(
      'same-origin',
    )
  }
})
