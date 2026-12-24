// The rules of the phone previews (#1328), without network or disk.

/** The Expo channel (and branch) of a pull request. */
export const channelOf = (number) => `pr-${number}`

/** The channel of main's app, which talks to staging and is never removed. */
export const STAGING_CHANNEL = 'staging'

/** The channel of the released app, which talks to production (#1424). */
export const PRODUCTION_CHANNEL = 'production'

/** A release's tag, or an error: the only versions production's app takes. */
export function releaseOf(version) {
  if (!/^v[0-9]+\.[0-9]+\.[0-9]+$/.test(version))
    throw new Error(`'${version}' is not a release tag (vX.Y.Z)`)
  return version
}

/** The pull request of a channel made here, or null for any other channel. */
export function pullOf(channel) {
  const match = /^pr-([1-9][0-9]{0,5})$/.exec(channel)
  return match ? Number(match[1]) : null
}

/**
 * The server the app talks to: the pull request's own preview when it has one
 * (preview.yml builds it when the apps or the packages change), else staging.
 */
export function apiOrigin(files, { preview, staging }) {
  return files.some((file) => /^(apps|packages)\//.test(file))
    ? preview
    : staging
}

/** Expo Go only opens an update made for its own SDK, named this way. */
export const runtimeOf = (sdkVersion) => `exposdk:${sdkVersion}`

/**
 * The app config published with the bundle: the app's own, without what only
 * its folder can resolve (plugins), and with Expo Go's runtime version.
 */
export function publishedConfig({ _internal, plugins, ...config }) {
  return {
    expo: { ...config, runtimeVersion: runtimeOf(config.sdkVersion) },
  }
}

/** The address Expo Go opens: always the channel's latest version. */
export function appAddress({ projectId, runtimeVersion, channel }) {
  const query = new URLSearchParams({
    'runtime-version': runtimeVersion,
    'channel-name': channel,
  })
  return `exp://u.expo.dev/${projectId}?${query}`
}

/** The same address as a picture, drawn by Expo. */
export function qrPicture({ projectId, runtimeVersion, channel }) {
  const query = new URLSearchParams({ projectId, runtimeVersion, channel })
  return `https://qr.expo.dev/eas-update?${query}`
}

/** The « À tester » section of a pull request's body, comments dropped. */
export function testSteps(body) {
  const text = (body ?? '').replace(/\r/g, '').replace(/<!--[\s\S]*?-->/g, '')
  const [, after] = text.split(/^##[ \t]*À tester[ \t]*$/m)
  return after ? after.split(/^#{1,2}[ \t]/m)[0].trim() : ''
}

export const MARKER = '<!-- capi-mobile-preview -->'

/** The comment kept up to date on the pull request, in the owner's language. */
export function commentBody({ published, commit, server, steps }) {
  const { channel } = published
  return [
    MARKER,
    "**L'app sur l'iPhone**, sans le Mac",
    '',
    `Dans Expo Go, connecté à ton compte Expo : projet « ${published.name} » › \`${channel}\`. Ou scanne ce code avec l'appareil photo :`,
    '',
    `<img src="${qrPicture(published).replaceAll('&', '&amp;')}" width="220" alt="Code QR de l'app ${channel}">`,
    '',
    `\`${appAddress(published)}\``,
    '',
    `Commit \`${commit.slice(0, 7)}\`, serveur ${server} (Tailscale, données de démo). Le code reste le même à chaque nouveau commit : ferme l'app et rouvre-la. Elle disparaît à la fermeture de la PR.`,
    ...(steps ? ['', '**À tester**', '', steps] : []),
  ].join('\n')
}

/** The summary of the run that published main's app, in the owner's language. */
export function stagingSummary({ published, commit, server }) {
  return [
    "**L'app de staging sur l'iPhone**",
    '',
    `Dans Expo Go, connecté à ton compte Expo : projet « ${published.name} » › \`${published.channel}\`. Ou scanne ce code, qui ne change pas d'une version à l'autre :`,
    '',
    `<img src="${qrPicture(published).replaceAll('&', '&amp;')}" width="220" alt="Code QR de l'app de staging">`,
    '',
    `\`${appAddress(published)}\``,
    '',
    `Commit \`${commit.slice(0, 7)}\`, serveur ${server} (Tailscale, données de démo).`,
  ].join('\n')
}

/** The summary of the run that published a release's app. */
export function productionSummary({ published, release, server }) {
  return [
    "**L'app de production sur l'iPhone**",
    '',
    `Dans Expo Go, connecté à ton compte Expo : projet « ${published.name} » › \`${published.channel}\`. Ou scanne ce code, qui ne change pas d'une version à l'autre :`,
    '',
    `<img src="${qrPicture(published).replaceAll('&', '&amp;')}" width="220" alt="Code QR de l'app de production">`,
    '',
    `\`${appAddress(published)}\``,
    '',
    `Version \`${release}\`, serveur ${server} (Tailscale, tes vraies données).`,
  ].join('\n')
}
