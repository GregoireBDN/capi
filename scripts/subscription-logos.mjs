#!/usr/bin/env node
// Subscription logos (#1217): a subscription named like a known brand shows
// the brand's mark, copied from `simple-icons` (pinned in apps/web) into
// `apps/web/public/brands/<slug>.svg`, so the app serves it itself: no logo
// API, no request to a third party, the CSP `img-src 'self'` holds, and the
// service worker leaves them out of the precached shell (they load on demand).
// The brands are written to `brand-logos.gen.ts` of `@capi/shared` (slug, title,
// names to match, hex), and their paths to the phone app's
// `brand-paths.gen.ts`. Simple Icons is CC0, but not every icon in it is: an
// icon whose
// package data names a licence other than CC0 is refused, and the package's
// licence and disclaimer are copied beside the files. The marks remain their
// owners' trademarks. The root `pnpm lint` runs this with `--check` and fails
// when the copies or the list differ from the package.
// Usage: node scripts/subscription-logos.mjs --check | --write
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = 'apps/web/node_modules/simple-icons'
const OUT_DIR = 'apps/web/public/brands'
const LIST = 'packages/shared/src/brand-logos.gen.ts'
// The same marks as paths, drawn by the phone app with react-native-svg.
const PATHS = 'apps/mobile/src/subscriptions/brand-paths.gen.ts'
const NOTICES = ['LICENSE.md', 'DISCLAIMER.md']

/**
 * The brands copied: subscriptions and fixed costs met in France (streaming,
 * music, games, cloud, software, AI, security, press, sport, phone, transport,
 * payments). Not the whole set, to keep the repo small; add a slug here and
 * run `--write`. Left out on purpose: names that are also common words
 * (« Max », « Box », « X »), which would match the wrong subscription.
 * Absent from Simple Icons (checked 2026-12-19): Canal+, Disney+, Prime Video,
 * SFR, Free, Bouygues Telecom, Basic-Fit, EDF, Adobe, Microsoft, Canva.
 */
const SLUGS = [
  // Video and music
  ...['netflix', 'youtube', 'youtubemusic', 'youtubetv', 'twitch'],
  ...['crunchyroll', 'paramountplus', 'appletv', 'hbo', 'hbomax', 'mubi'],
  ...['rakuten', 'plex', 'spotify', 'deezer', 'applemusic', 'tidal'],
  ...['soundcloud', 'audible', 'pandora', 'shazam'],
  // Games
  ...['playstation', 'steam', 'ubisoft', 'ea', 'epicgames', 'applearcade'],
  ...['googleplay'],
  // Cloud, software, AI
  ...['apple', 'icloud', 'google', 'googledrive', 'googlecloud', 'dropbox'],
  ...['mega', 'backblaze', 'notion', 'evernote', 'todoist', 'ticktick'],
  ...['obsidian', 'raycast', 'grammarly', 'deepl', 'feedly', 'instapaper'],
  ...['claude', 'anthropic', 'perplexity', 'mistralai', 'github', 'gitlab'],
  ...['jetbrains', 'cursor', 'figma', 'zoom', 'discord', 'telegram'],
  ...['whatsapp', 'signal', 'medium', 'substack', 'patreon', 'pinterest'],
  ...['snapchat', 'tinder'],
  // Hosting
  ...['ionos', 'ovh', 'hetzner', 'scaleway', 'digitalocean', 'cloudflare'],
  ...['tailscale'],
  // Security
  ...['1password', 'bitwarden', 'dashlane', 'lastpass', 'nordvpn'],
  ...['expressvpn', 'protonvpn', 'surfshark', 'proton', 'protonmail'],
  ...['kaspersky', 'norton', 'bitdefender', 'avast', 'mcafee'],
  ...['malwarebytes'],
  // Sport, health, learning, food
  ...['duolingo', 'strava', 'peloton', 'fitbit', 'garmin', 'headspace'],
  ...['hellofresh', 'uber', 'ubereats', 'deliveroo'],
  // Phone, transport, money, press
  ...['orange', 'sncf', 'lydia', 'revolut', 'paypal', 'n26', 'wise'],
  ...['vinted', 'lequipe', 'theguardian', 'newyorktimes'],
]

/** Other names a subscription may carry, beside the brand's title. */
const EXTRA_NAMES = {
  appletv: ['Apple TV+'],
  icloud: ['iCloud+'],
  hbomax: ['HBO Max'],
  playstation: ['PS Plus', 'PlayStation Plus'],
  youtube: ['YouTube Premium'],
  googledrive: ['Google One'],
  sncf: ['SNCF Connect', 'TGV Max'],
  lequipe: ["L'Équipe"],
  newyorktimes: ['NYTimes', 'NYT'],
  theguardian: ['Guardian'],
  claude: ['Claude.ai'],
}

const ALLOWED_LICENCES = new Set(['CC0-1.0'])

async function expected() {
  const pkg = join(root, PACKAGE)
  if (!existsSync(pkg)) {
    console.error(`subscription-logos: ${PACKAGE} is missing, run pnpm install`)
    process.exit(1)
  }
  const data = JSON.parse(
    readFileSync(join(pkg, 'data/simple-icons.json'), 'utf8'),
  )
  const bySlug = new Map(data.map((icon) => [icon.slug, icon]))
  const files = new Map()
  const entries = []
  for (const slug of [...SLUGS].sort()) {
    const icon = bySlug.get(slug)
    if (!icon) {
      console.error(`subscription-logos: no icon ${slug} in the set`)
      process.exit(1)
    }
    if (icon.license && !ALLOWED_LICENCES.has(icon.license.type)) {
      console.error(
        `subscription-logos: ${slug} is under ${icon.license.type}, not copied`,
      )
      process.exit(1)
    }
    files.set(
      `${slug}.svg`,
      readFileSync(join(pkg, 'icons', `${slug}.svg`), 'utf8'),
    )
    const aka = [
      ...(icon.aliases?.aka ?? []),
      ...(icon.aliases?.loc ? Object.values(icon.aliases.loc) : []),
      ...(EXTRA_NAMES[slug] ?? []),
    ]
    entries.push({ slug, title: icon.title, hex: icon.hex, aka })
  }
  for (const name of NOTICES) {
    files.set(name, readFileSync(join(pkg, name), 'utf8'))
  }
  const version = JSON.parse(
    readFileSync(join(pkg, 'package.json'), 'utf8'),
  ).version
  const quote = (text) => `'${text.replaceAll("'", "\\'")}'`
  const rows = entries.map(
    ({ slug, title, hex, aka }) =>
      `  { slug: ${quote(slug)}, title: ${quote(title)}, hex: '${hex}', aka: [${aka.map(quote).join(', ')}] },`,
  )
  const list = [
    `// Generated by scripts/subscription-logos.mjs from simple-icons@${version}`,
    "// (CC0-1.0, the marks remain their owners' trademarks): never edit by",
    '// hand, run `node scripts/subscription-logos.mjs --write`.',
    '',
    '/** A brand whose mark is served at `/brands/<slug>.svg`. */',
    'export type BrandLogo = {',
    '  slug: string',
    '  title: string',
    '  /** The brand colour, without `#` (unused by the wallet palette). */',
    '  hex: string',
    '  /** Other names that match it, beside its title. */',
    '  aka: readonly string[]',
    '}',
    '',
    'export const BRAND_LOGOS: readonly BrandLogo[] = [',
    ...rows,
    ']',
    '',
  ].join('\n')
  const paths = [
    `// Generated by scripts/subscription-logos.mjs from simple-icons@${version}`,
    "// (CC0-1.0, the marks remain their owners' trademarks): never edit by",
    '// hand, run `node scripts/subscription-logos.mjs --write`.',
    '',
    "/** Each brand's mark as one path on a 24 × 24 grid, by slug. */",
    'export const BRAND_PATHS: Record<string, string> = {',
    ...entries.map(({ slug }) => {
      const drawn = /<path d="([^"]+)"\/>/.exec(files.get(`${slug}.svg`))
      if (!drawn) {
        console.error(`subscription-logos: ${slug} is not one path`)
        process.exit(1)
      }
      return `  ${quote(slug)}: '${drawn[1]}',`
    }),
    '}',
    '',
  ].join('\n')
  // Written as Prettier would, so lint-staged leaves the files as they are.
  const prettier = await import('prettier')
  const written = async (file, text) =>
    prettier.format(text, {
      ...(await prettier.resolveConfig(join(root, file))),
      filepath: join(root, file),
    })
  return {
    files,
    list: await written(LIST, list),
    paths: await written(PATHS, paths),
    count: entries.length,
  }
}

async function main() {
  const mode = process.argv[2]
  if (mode !== '--check' && mode !== '--write') {
    console.error(
      'Usage: node scripts/subscription-logos.mjs --check | --write',
    )
    process.exit(2)
  }
  const { files, list, paths, count } = await expected()
  const outDir = join(root, OUT_DIR)
  if (mode === '--write') {
    rmSync(outDir, { recursive: true, force: true })
    mkdirSync(outDir, { recursive: true })
    for (const [name, content] of files) {
      writeFileSync(join(outDir, name), content)
    }
    writeFileSync(join(root, LIST), list)
    writeFileSync(join(root, PATHS), paths)
    console.log(`subscription-logos: ${count} logos written`)
    return
  }
  const present = existsSync(outDir) ? readdirSync(outDir).sort() : []
  const wanted = [...files.keys()].sort()
  const drift =
    present.join() !== wanted.join() ||
    wanted.some(
      (name) => readFileSync(join(outDir, name), 'utf8') !== files.get(name),
    ) ||
    [
      [LIST, list],
      [PATHS, paths],
    ].some(
      ([file, text]) =>
        !existsSync(join(root, file)) ||
        readFileSync(join(root, file), 'utf8') !== text,
    )
  if (drift) {
    console.error(
      'subscription-logos: public/brands differs from simple-icons, run node scripts/subscription-logos.mjs --write',
    )
    process.exit(1)
  }
  console.log(`subscription-logos: ${count} logos in step`)
}

await main()
