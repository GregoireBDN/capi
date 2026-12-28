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

/**
 * What the Aperçus panel asked of a pull request's app: its number, and
 * `publish` or `cut`. Its payload comes from a `repository_dispatch` event,
 * which only a token that can write to the repository sends.
 */
export function askedOf(payload) {
  const { number, do: action } = payload ?? {}
  if (!Number.isInteger(number) || pullOf(channelOf(number)) !== number)
    throw new Error('the request names no pull request')
  if (action !== 'publish' && action !== 'cut')
    throw new Error('the request asks neither to publish nor to cut')
  return { number, action }
}

/**
 * Whether a run builds the app of a pull request, and of which commit: one
 * asked from the panel takes its latest commit, one started by a push nothing
 * when the owner cut the app (`said`, its comment), until he asks again.
 */
export function targetOf({ asked, pull, said, repository }) {
  if (pull.state !== 'open')
    throw new Error(`pull request ${pull.number} is not open`)
  if (pull.head.repo?.full_name !== repository)
    throw new Error(`pull request ${pull.number} comes from a fork`)
  return {
    go: asked ? asked.action === 'publish' : !said?.includes(CUT_MARKER),
    sha: pull.head.sha,
  }
}

/**
 * The channel a run may publish on, or an error (#1466). A pull request's
 * event only ever reaches its own `pr-<n>` channel, whatever else the run was
 * told; staging's and production's are published from main alone.
 */
export function publishChannel({ event, pull, release, ref }) {
  if (
    String(event).startsWith('pull_request') ||
    event === 'repository_dispatch'
  ) {
    if (release) throw new Error('a pull request cannot publish a release')
    if (!Number.isInteger(pull) || pullOf(channelOf(pull)) !== pull)
      throw new Error('the event names no pull request')
    return channelOf(pull)
  }
  if (ref !== 'refs/heads/main')
    throw new Error(`'${ref}' cannot publish: only main does`)
  if (!release) return STAGING_CHANNEL
  releaseOf(release)
  return PRODUCTION_CHANNEL
}

/** The pull request of a channel made here, or null for any other channel. */
export function pullOf(channel) {
  const match = /^pr-([1-9][0-9]{0,5})$/.exec(channel)
  return match ? Number(match[1]) : null
}

/**
 * The server the app talks to. Staging is always up, a preview sleeps until
 * the owner opens it: only a pull request that changes the API, or the rules
 * it shares with the apps, needs its own.
 */
export function apiOrigin(files, { preview, staging }) {
  return files.some((file) => /^(apps\/api|packages\/shared)\//.test(file))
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

/**
 * The config a build brought, as `publish` hands it to eas-cli (#1466). The
 * build is a pull request's work, so it is text and nothing more: what would
 * make eas-cli load a file (plugins, hooks) or choose where the update goes
 * (owner, project, update server) is dropped, and the project's name and slug
 * are main's.
 */
export function trustedConfig(packed, { name, slug }) {
  const { plugins, hooks, owner, updates, _internal, extra, ...config } =
    packed?.expo ?? {}
  const { sdkVersion } = config
  if (
    typeof sdkVersion !== 'string' ||
    !/^[0-9]+\.[0-9]+\.[0-9]+$/.test(sdkVersion)
  )
    throw new Error('the build names no Expo SDK version')
  const { eas, ...rest } = extra ?? {}
  return {
    expo: {
      ...config,
      extra: rest,
      name,
      slug,
      runtimeVersion: runtimeOf(sdkVersion),
    },
  }
}

/**
 * Refuses a bundle whose list of files (dist/metadata.json) names one outside
 * its own folder: eas-cli uploads what that list names.
 */
export function checkedBundle(metadata) {
  const paths = Object.values(metadata?.fileMetadata ?? {}).flatMap(
    ({ bundle, assets = [] }) => [bundle, ...assets.map((asset) => asset.path)],
  )
  if (!paths.length) throw new Error('the build lists no bundle')
  for (const path of paths) {
    const inside =
      typeof path === 'string' &&
      path !== '' &&
      !/^([\\/]|[A-Za-z]:)/.test(path) &&
      !path.split(/[\\/]/).includes('..')
    if (!inside) throw new Error('the build lists a file outside its folder')
  }
}

/**
 * The server a build says it was made for, or an error when it is not one of
 * its own: the text ends up in a comment or a summary.
 */
export function checkedServer(server, { domain, pull, release }) {
  const own = release
    ? [`https://capi.${domain}`]
    : [
        `https://capi-staging.${domain}`,
        ...(pull ? [`https://capi-pr-${pull}.${domain}`] : []),
      ]
  if (!own.includes(server))
    throw new Error('the build names a server that is not its own')
  return server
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

/** In the comment of an app the owner cut: no push publishes it again. */
export const CUT_MARKER = '<!-- expo:cut -->'

/** The comment once the app was cut from the Aperçus panel. */
export const cutBody = () =>
  [
    MARKER,
    CUT_MARKER,
    "**L'app sur l'iPhone** : coupée depuis Aperçus.",
    '',
    '« Générer », sur la carte de cette pull request dans Aperçus, la publie de nouveau.',
  ].join('\n')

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

/** The build profiles a run may send to TestFlight (#1350). */
export const BUILD_PROFILES = ['production', 'staging']

/**
 * What a signed build is made of, or an error (#1350): the profile, the
 * release it is the app of, a build number that only grows, Expo's project
 * and the App Store Connect app the build is sent to. None of them is in the
 * repository: the run names them.
 */
export function buildPlan({ profile, release, build, projectId, ascAppId }) {
  if (!BUILD_PROFILES.includes(profile))
    throw new Error(`'${profile}' is not production or staging`)
  releaseOf(String(release))
  if (!/^[1-9][0-9]{0,8}$/.test(String(build)))
    throw new Error(`'${build}' is not a build number`)
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(String(projectId)))
    throw new Error('EAS_PROJECT_ID is not the id of an Expo project')
  if (!/^[0-9]{6,12}$/.test(String(ascAppId)))
    throw new Error(`the App Store Connect app of ${profile} is not set`)
  return {
    profile,
    ascAppId: String(ascAppId),
    env: {
      APP_VERSION: release,
      APP_BUILD: String(build),
      EAS_PROJECT_ID: projectId,
    },
  }
}

/**
 * eas.json with what the plan names: Expo's Macs only know the variables
 * written in the profile, never the ones of the machine that asked.
 */
export function plannedEas(eas, { profile, ascAppId, env }) {
  const asked = eas.build?.[profile]
  if (!asked) throw new Error(`eas.json has no '${profile}' profile`)
  return {
    ...eas,
    build: {
      ...eas.build,
      [profile]: { ...asked, env: { ...asked.env, ...env } },
    },
    submit: { ...eas.submit, [profile]: { ios: { ascAppId } } },
  }
}
