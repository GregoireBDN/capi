import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  apiOf,
  buildNumberOf,
  variantConfig,
  variantOf,
  VARIANTS,
  versionOf,
} from '../../app.config'
import type { Variant } from '../../app.config'

const APP = join(import.meta.dirname, '../..')
const readJson = (file: string) =>
  JSON.parse(readFileSync(join(APP, file), 'utf8'))
const base = readJson('app.json').expo

const built = (variant: Variant) =>
  variantConfig(base, {
    APP_VARIANT: variant,
    EXPO_PUBLIC_API_URL: VARIANTS[variant].api,
    APP_VERSION: 'v0.15.0',
    APP_BUILD: '42',
  })

describe('the app of each build (#1500)', () => {
  it('gives production and staging their own name, identifier and server', () => {
    const [production, staging] = [built('production'), built('staging')]
    expect(production).toMatchObject({
      name: 'Capi',
      scheme: 'capi',
      version: '0.15.0',
      ios: { bundleIdentifier: 'cloud.gbodin.capi', buildNumber: '42' },
      extra: { variant: 'production', api: 'https://capi.gbodin.cloud' },
    })
    expect(staging).toMatchObject({
      name: 'Capi Staging',
      ios: { bundleIdentifier: 'cloud.gbodin.capi.staging' },
      extra: { api: 'https://capi-staging.gbodin.cloud' },
    })
    for (const key of ['name', 'bundleIdentifier', 'scheme', 'icon'] as const) {
      const values = Object.values(VARIANTS).map((variant) => variant[key])
      expect(new Set(values).size).toBe(values.length)
    }
  })

  it('keeps what app.json says of every build', () => {
    const { ios, plugins } = built('production')
    expect(ios.privacyManifests).toEqual(base.ios.privacyManifests)
    expect(ios.config).toEqual({ usesNonExemptEncryption: false })
    expect(plugins.slice(0, -1)).toEqual(base.plugins)
  })

  it('signs each build for the push service it receives through (#1352)', () => {
    const push = (variant: Variant) => built(variant).plugins.at(-1)
    expect(push('production')).toEqual([
      'expo-notifications',
      { mode: 'production' },
    ])
    expect(push('staging')).toEqual(push('production'))
    expect(variantConfig(base, {}).plugins.at(-1)).toEqual([
      'expo-notifications',
      { mode: 'development' },
    ])
  })

  it('opens the invitation links of production’s site only (#1666)', () => {
    expect(built('production').ios.associatedDomains).toEqual([
      'applinks:capi.gbodin.cloud',
    ])
    expect(built('staging').ios).not.toHaveProperty('associatedDomains')
    expect(variantConfig(base, {}).ios).not.toHaveProperty('associatedDomains')
  })

  it('is the development app when nothing is asked', () => {
    expect(variantOf({})).toBe('development')
    expect(variantOf({ APP_VARIANT: '' })).toBe('development')
    const config = variantConfig(base, {
      EXPO_PUBLIC_API_URL: 'https://capi-pr-12.gbodin.cloud',
    })
    expect(config.name).toBe('Capi Dev')
    expect(config.version).toBe(base.version)
    expect(config.ios).not.toHaveProperty('buildNumber')
    expect(config.extra.api).toBe('https://capi-pr-12.gbodin.cloud')
    expect(config.extra).not.toHaveProperty('eas')
  })

  it('refuses a variant, a version or a build number it does not know', () => {
    expect(() => variantOf({ APP_VARIANT: 'prod' })).toThrow()
    expect(() => variantOf({ APP_VARIANT: 'constructor' })).toThrow()
    expect(versionOf('1.2.3', '0.0.1')).toBe('1.2.3')
    expect(versionOf(undefined, '0.0.1')).toBe('0.0.1')
    for (const version of ['main', 'v1.2', '1.2.3-beta', 'v1.2.3.4'])
      expect(() => versionOf(version, '0.0.1')).toThrow()
    expect(buildNumberOf(undefined)).toBeUndefined()
    for (const build of ['0', '1.2', 'abc', '-3'])
      expect(() => buildNumberOf(build)).toThrow()
  })

  it('never builds production or staging for another server', () => {
    const staging = VARIANTS.staging.api
    expect(() => apiOf('production', {})).toThrow()
    expect(() =>
      apiOf('production', { EXPO_PUBLIC_API_URL: staging }),
    ).toThrow()
    expect(() =>
      apiOf('staging', { EXPO_PUBLIC_API_URL: VARIANTS.production.api }),
    ).toThrow()
  })

  it('names Expo’s project only when the build does', () => {
    const config = variantConfig(base, { EAS_PROJECT_ID: 'abc' })
    expect(config.extra.eas).toEqual({ projectId: 'abc' })
  })
})

describe('eas.json', () => {
  const { build } = readJson('eas.json')

  it('has one profile per app, each built for its own server', () => {
    expect(Object.keys(build).sort()).toEqual(Object.keys(VARIANTS).sort())
    for (const [profile, { env }] of Object.entries<{
      env: Record<string, string>
    }>(build)) {
      expect(env.APP_VARIANT).toBe(profile)
      expect(() => variantConfig(base, env)).not.toThrow()
    }
    expect(build.production.env.EXPO_PUBLIC_API_URL).toBe(
      VARIANTS.production.api,
    )
    expect(build.staging.env.EXPO_PUBLIC_API_URL).toBe(VARIANTS.staging.api)
  })

  it('uses the channels of the Expo Go links', () => {
    expect(build.production.channel).toBe('production')
    expect(build.staging.channel).toBe('staging')
  })
})

describe('what the iPhone asks and is told', () => {
  const texts = JSON.stringify(base.plugins)

  it('offers Capi for a PDF or a CSV shared by another app (#1640)', () => {
    const infoPlist = built('production').ios.infoPlist ?? {}
    const [type, ...others] = infoPlist.CFBundleDocumentTypes
    expect(others).toEqual([])
    expect(type.LSItemContentTypes).toEqual([
      'com.adobe.pdf',
      'public.comma-separated-values-text',
    ])
    // Never the app that opens every PDF of the phone.
    expect(type.LSHandlerRank).toBe('Alternate')
    // A copy is handed over: the other app's file is never touched.
    expect(infoPlist.LSSupportsOpeningDocumentsInPlace).toBe(false)
  })

  it('explains each permission in French', () => {
    expect(texts).toContain('"cameraPermission":"Capi ')
    expect(texts).toContain('"photosPermission":"Capi ')
    expect(texts).toContain('"faceIDPermission":"Capi ')
    expect(texts).toContain('"speechRecognitionPermission":"Capi ')
    // `false` in one plugin would take the text away from the other, and an
    // iPhone closes an app that opens its microphone without one (#1678).
    const asked = [...texts.matchAll(/"microphonePermission":([^,}]+)/g)]
    expect(asked).toHaveLength(2)
    expect(new Set(asked.map(([, text]) => text)).size).toBe(1)
    expect(asked[0][1]).toMatch(/^"Capi .*reste sur ton iPhone/)
  })

  it('declares no tracking, and why each system API is read', () => {
    const manifest = base.ios.privacyManifests
    expect(manifest.NSPrivacyTracking).toBe(false)
    expect(manifest.NSPrivacyTrackingDomains).toEqual([])
    for (const type of manifest.NSPrivacyCollectedDataTypes) {
      expect(type.NSPrivacyCollectedDataTypeTracking).toBe(false)
      // Capi's own count of its testers' use (#1681): the one thing not
      // collected for the app to work.
      const counted =
        type.NSPrivacyCollectedDataType ===
        'NSPrivacyCollectedDataTypeProductInteraction'
      expect(type.NSPrivacyCollectedDataTypePurposes).toEqual([
        counted
          ? 'NSPrivacyCollectedDataTypePurposeAnalytics'
          : 'NSPrivacyCollectedDataTypePurposeAppFunctionality',
      ])
    }
    for (const api of manifest.NSPrivacyAccessedAPITypes)
      expect(api.NSPrivacyAccessedAPITypeReasons.length).toBeGreaterThan(0)
  })
})
