import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * The three apps one code base builds (#1500), each installed beside the
 * others: its own name, identifier, link scheme, icon and server. Chosen by
 * `APP_VARIANT`, which the profiles of `eas.json` set; without it the app is
 * the development one (Expo Go, the simulator's screenshots).
 * Doc: docs/domain/mobile/builds.md.
 */
export const VARIANTS = {
  production: {
    name: 'Capi',
    bundleIdentifier: 'cloud.gbodin.capi',
    scheme: 'capi',
    icon: './assets/app/icon.png',
    api: 'https://capi.gbodin.cloud',
  },
  staging: {
    name: 'Capi Staging',
    bundleIdentifier: 'cloud.gbodin.capi.staging',
    scheme: 'capi-staging',
    icon: './assets/app/icon-staging.png',
    api: 'https://capi-staging.gbodin.cloud',
  },
  development: {
    name: 'Capi Dev',
    bundleIdentifier: 'cloud.gbodin.capi.dev',
    scheme: 'capi-dev',
    icon: './assets/app/icon-development.png',
    api: 'https://capi-staging.gbodin.cloud',
  },
} as const

export type Variant = keyof typeof VARIANTS

type Env = Record<string, string | undefined>

export function variantOf(env: Env): Variant {
  const name = env.APP_VARIANT || 'development'
  if (!Object.hasOwn(VARIANTS, name))
    throw new Error(
      `APP_VARIANT '${name}' is not production, staging or development`,
    )
  return name as Variant
}

/**
 * The app's version is the release it was built from: `APP_VERSION` is the
 * tag (`v0.15.0` or `0.15.0`). Without it, the version written in app.json.
 */
export function versionOf(value: string | undefined, fallback: string): string {
  if (!value) return fallback
  const version = /^v?([0-9]+\.[0-9]+\.[0-9]+)$/.exec(value)?.[1]
  if (!version)
    throw new Error(`APP_VERSION '${value}' is not a release (vX.Y.Z)`)
  return version
}

/** Apple wants a build number that only grows: the run's number (`APP_BUILD`). */
export function buildNumberOf(value: string | undefined): string | undefined {
  if (!value) return undefined
  if (!/^[1-9][0-9]{0,8}$/.test(value))
    throw new Error(`APP_BUILD '${value}' is not a whole number`)
  return value
}

/**
 * The server the app is bundled for (`EXPO_PUBLIC_API_URL`, read by
 * `src/lib/api-client.ts`). Production's and staging's apps only ever talk
 * to their own: a wrong one stops the build instead of shipping, say, real
 * accounts' app pointed at demo data.
 */
export function apiOf(variant: Variant, env: Env): string {
  const own = VARIANTS[variant].api
  const asked = env.EXPO_PUBLIC_API_URL
  if (variant === 'development') return asked || own
  if (asked !== own)
    throw new Error(
      `the ${variant} app is built with EXPO_PUBLIC_API_URL=${own}`,
    )
  return own
}

/**
 * Apple's push service the build is signed for (#1352): the stores and
 * TestFlight receive through `production`, a development build through
 * the sandbox. `src/lib/push.ts` tells the API which, from the variant.
 */
export function pushPlugin(variant: Variant): [string, { mode: string }] {
  return [
    'expo-notifications',
    { mode: variant === 'development' ? 'development' : 'production' },
  ]
}

/**
 * The site whose invitation links open in the app (#1666): production's
 * alone. Apple reads `/.well-known/apple-app-site-association` there from
 * the internet, which staging never is on; the web server answers it
 * (`apps/web/src/lib/app-links.ts`).
 */
export const linkedDomains = (variant: Variant): string[] =>
  variant === 'production'
    ? [`applinks:${new URL(VARIANTS.production.api).host}`]
    : []

/** app.json dressed as the variant `env` asks for. */
export function variantConfig(base: Partial<ExpoConfig>, env: Env) {
  const variant = variantOf(env)
  const { name, bundleIdentifier, scheme, icon } = VARIANTS[variant]
  const buildNumber = buildNumberOf(env.APP_BUILD)
  const associatedDomains = linkedDomains(variant)
  return {
    ...base,
    slug: base.slug ?? 'capi',
    name,
    scheme,
    icon,
    version: versionOf(env.APP_VERSION, base.version ?? '0.0.1'),
    plugins: [...(base.plugins ?? []), pushPlugin(variant)],
    ios: {
      ...base.ios,
      bundleIdentifier,
      ...(buildNumber ? { buildNumber } : {}),
      ...(associatedDomains.length ? { associatedDomains } : {}),
    },
    extra: {
      ...base.extra,
      variant,
      api: apiOf(variant, env),
      // Expo's project, named by the build only: no id in the repository.
      ...(env.EAS_PROJECT_ID ? { eas: { projectId: env.EAS_PROJECT_ID } } : {}),
    },
  }
}

export default ({ config }: ConfigContext): ExpoConfig =>
  variantConfig(config, process.env)
