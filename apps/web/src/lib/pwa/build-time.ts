/**
 * When the running version was built (#1006): staging and previews show it in
 * their strip (`EnvironmentStrip`), so the owner sees at a glance whether his
 * phone runs the last deploy. Production shows nothing (#581).
 */

/** Replaced at build time (`plugins/service-worker.ts`); absent in tests. */
declare const __CAPI_BUILT_AT__: string | undefined

/** The build's time (ISO), only in production builds (not `pnpm dev`). */
export function buildTime(): string | null {
  if (!import.meta.env.PROD) return null
  return typeof __CAPI_BUILT_AT__ === 'string' ? __CAPI_BUILT_AT__ : null
}

const PARTS = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** « 11 déc. 15:38 », in Paris time; null for a missing or broken value. */
export function formatBuildTime(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    PARTS.formatToParts(date).find((p) => p.type === type)?.value ?? ''
  return `${part('day')} ${part('month')} ${part('hour')}:${part('minute')}`
}
