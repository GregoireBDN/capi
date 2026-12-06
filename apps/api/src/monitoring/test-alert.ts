import '#/load-env'
import { env } from '#/config/env'
import { sendSecurityAlert } from './security-alerts'

/**
 * `node dist/monitoring/test-alert.js` (#570), in the `api` container: sends
 * one test alert to SECURITY_ALERT_URL, to check the phone receives it.
 */
async function main() {
  const host = new URL(env.APP_URL).host
  const sent = await sendSecurityAlert(
    {
      title: `Capi · ${host} : essai d’alerte`,
      message: 'Ceci est un essai. Rien à faire.',
      priority: 3,
      tags: ['white_check_mark'],
    },
    { url: env.SECURITY_ALERT_URL, token: env.SECURITY_ALERT_TOKEN },
  )
  console.log(
    sent
      ? 'Test alert sent (#570).'
      : 'SECURITY_ALERT_URL is unset: nothing sent.',
  )
}

main().catch((err: unknown) => {
  console.error('Test alert failed:', (err as Error).message)
  process.exit(1)
})
