/**
 * Who runs Capi (#571): the controller under the GDPR and the publisher
 * under the LCEN, shown on `/confidentialite` and `/conditions`. Change it
 * here only. The contact address forwards to the owner's mailbox (infra).
 */
export const CONTROLLER = {
  name: 'Grégoire Bodin',
  email: 'confidentialite@gbodin.cloud',
} as const

/** The server's host, named in the legal notice (LCEN art. 6). */
export const HOST = {
  name: 'Hostinger International Ltd',
  address: '61 Lordou Vironos, 6023 Larnaca, Chypre',
  site: 'https://www.hostinger.com',
} as const

/**
 * Date of the last change to the policy or the terms, in words. Bump it in
 * the PR that changes either text (`docs/gdpr/README.md`); a change to the
 * terms also bumps `TERMS_VERSION` in `apps/api/src/legal/terms-version.ts`,
 * which shows them once to everyone at their next visit (#761).
 */
export const LEGAL_UPDATED_ON = '11 décembre 2026'
