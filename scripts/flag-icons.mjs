#!/usr/bin/env node
// Flags of a trip's envelope: an envelope may take a country's flag in place
// of an icon, copied from `circle-flags` (MIT, pinned in apps/web) into
// `apps/web/public/flags/<code>.svg`, so the app serves them itself: no
// request to a third party, the CSP `img-src 'self'` holds, and the service
// worker leaves them out of the precached shell (they load on demand). The
// set's round mask is taken off: each badge cuts the flag to its own shape
// (a disc, a page's tile). The names are written to `flags.gen.ts` of
// `@capi/shared`, the drawings to the phone app's `flags.gen.ts`, drawn with
// `react-native-svg`. The root `pnpm lint` runs this with `--check` and fails
// when the copies or the list differ from the package.
// Usage: node scripts/flag-icons.mjs --check | --write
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
import * as prettier from 'prettier'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PACKAGE = 'apps/web/node_modules/circle-flags'
const OUT_DIR = 'apps/web/public/flags'
const LIST = 'packages/shared/src/flags.gen.ts'
const DRAWINGS = 'apps/mobile/src/lib/flags.gen.ts'
const LICENCE = 'LICENSE.md'

/**
 * Where a trip can go, by its name in French: the countries, and the
 * territories one travels to under their own name.
 */
const FLAGS = {
  ad: 'Andorre',
  ae: 'Émirats arabes unis',
  af: 'Afghanistan',
  ag: 'Antigua-et-Barbuda',
  al: 'Albanie',
  am: 'Arménie',
  ao: 'Angola',
  ar: 'Argentine',
  at: 'Autriche',
  au: 'Australie',
  aw: 'Aruba',
  az: 'Azerbaïdjan',
  ba: 'Bosnie-Herzégovine',
  bb: 'Barbade',
  bd: 'Bangladesh',
  be: 'Belgique',
  bf: 'Burkina Faso',
  bg: 'Bulgarie',
  bh: 'Bahreïn',
  bi: 'Burundi',
  bj: 'Bénin',
  bl: 'Saint-Barthélemy',
  bn: 'Brunei',
  bo: 'Bolivie',
  br: 'Brésil',
  bs: 'Bahamas',
  bt: 'Bhoutan',
  bw: 'Botswana',
  by: 'Biélorussie',
  bz: 'Belize',
  ca: 'Canada',
  cd: 'Congo (RDC)',
  cg: 'Congo',
  ch: 'Suisse',
  ci: 'Côte d’Ivoire',
  cl: 'Chili',
  cm: 'Cameroun',
  cn: 'Chine',
  co: 'Colombie',
  cr: 'Costa Rica',
  cu: 'Cuba',
  cv: 'Cap-Vert',
  cw: 'Curaçao',
  cy: 'Chypre',
  cz: 'Tchéquie',
  de: 'Allemagne',
  dj: 'Djibouti',
  dk: 'Danemark',
  dm: 'Dominique',
  dz: 'Algérie',
  ec: 'Équateur',
  ee: 'Estonie',
  eg: 'Égypte',
  er: 'Érythrée',
  es: 'Espagne',
  'es-cn': 'Îles Canaries',
  'es-ct': 'Catalogne',
  'es-ib': 'Îles Baléares',
  et: 'Éthiopie',
  eu: 'Europe',
  fi: 'Finlande',
  fj: 'Fidji',
  fm: 'Micronésie',
  fo: 'Îles Féroé',
  fr: 'France',
  'fr-20r': 'Corse',
  'fr-bre': 'Bretagne',
  ga: 'Gabon',
  gb: 'Royaume-Uni',
  'gb-eng': 'Angleterre',
  'gb-nir': 'Irlande du Nord',
  'gb-sct': 'Écosse',
  'gb-wls': 'Pays de Galles',
  gd: 'Grenade',
  ge: 'Géorgie',
  gf: 'Guyane française',
  gh: 'Ghana',
  gi: 'Gibraltar',
  gl: 'Groenland',
  gm: 'Gambie',
  gn: 'Guinée',
  gp: 'Guadeloupe',
  gq: 'Guinée équatoriale',
  gr: 'Grèce',
  gt: 'Guatemala',
  gw: 'Guinée-Bissau',
  gy: 'Guyana',
  hk: 'Hong Kong',
  hn: 'Honduras',
  hr: 'Croatie',
  ht: 'Haïti',
  hu: 'Hongrie',
  id: 'Indonésie',
  ie: 'Irlande',
  il: 'Israël',
  in: 'Inde',
  iq: 'Irak',
  ir: 'Iran',
  is: 'Islande',
  it: 'Italie',
  jm: 'Jamaïque',
  jo: 'Jordanie',
  jp: 'Japon',
  ke: 'Kenya',
  kg: 'Kirghizstan',
  kh: 'Cambodge',
  ki: 'Kiribati',
  km: 'Comores',
  kn: 'Saint-Christophe-et-Niévès',
  kp: 'Corée du Nord',
  kr: 'Corée du Sud',
  kw: 'Koweït',
  kz: 'Kazakhstan',
  la: 'Laos',
  lb: 'Liban',
  lc: 'Sainte-Lucie',
  li: 'Liechtenstein',
  lk: 'Sri Lanka',
  lr: 'Liberia',
  ls: 'Lesotho',
  lt: 'Lituanie',
  lu: 'Luxembourg',
  lv: 'Lettonie',
  ly: 'Libye',
  ma: 'Maroc',
  mc: 'Monaco',
  md: 'Moldavie',
  me: 'Monténégro',
  mf: 'Saint-Martin',
  mg: 'Madagascar',
  mh: 'Îles Marshall',
  mk: 'Macédoine du Nord',
  ml: 'Mali',
  mm: 'Birmanie',
  mn: 'Mongolie',
  mo: 'Macao',
  mq: 'Martinique',
  mr: 'Mauritanie',
  mt: 'Malte',
  mu: 'Maurice',
  mv: 'Maldives',
  mw: 'Malawi',
  mx: 'Mexique',
  my: 'Malaisie',
  mz: 'Mozambique',
  na: 'Namibie',
  nc: 'Nouvelle-Calédonie',
  ne: 'Niger',
  ng: 'Nigeria',
  ni: 'Nicaragua',
  nl: 'Pays-Bas',
  no: 'Norvège',
  np: 'Népal',
  nr: 'Nauru',
  nz: 'Nouvelle-Zélande',
  om: 'Oman',
  pa: 'Panama',
  pe: 'Pérou',
  pf: 'Polynésie française',
  pg: 'Papouasie-Nouvelle-Guinée',
  ph: 'Philippines',
  pk: 'Pakistan',
  pl: 'Pologne',
  pm: 'Saint-Pierre-et-Miquelon',
  pr: 'Porto Rico',
  ps: 'Palestine',
  pt: 'Portugal',
  'pt-20': 'Açores',
  'pt-30': 'Madère',
  pw: 'Palaos',
  py: 'Paraguay',
  qa: 'Qatar',
  re: 'La Réunion',
  ro: 'Roumanie',
  rs: 'Serbie',
  ru: 'Russie',
  rw: 'Rwanda',
  sa: 'Arabie saoudite',
  sb: 'Îles Salomon',
  sc: 'Seychelles',
  sd: 'Soudan',
  se: 'Suède',
  sg: 'Singapour',
  si: 'Slovénie',
  sk: 'Slovaquie',
  sl: 'Sierra Leone',
  sm: 'Saint-Marin',
  sn: 'Sénégal',
  so: 'Somalie',
  sr: 'Suriname',
  ss: 'Soudan du Sud',
  st: 'Sao Tomé-et-Principe',
  sv: 'Salvador',
  sy: 'Syrie',
  sz: 'Eswatini',
  td: 'Tchad',
  tg: 'Togo',
  th: 'Thaïlande',
  tj: 'Tadjikistan',
  tl: 'Timor oriental',
  tm: 'Turkménistan',
  tn: 'Tunisie',
  to: 'Tonga',
  tr: 'Turquie',
  tt: 'Trinité-et-Tobago',
  tv: 'Tuvalu',
  tw: 'Taïwan',
  tz: 'Tanzanie',
  ua: 'Ukraine',
  ug: 'Ouganda',
  us: 'États-Unis',
  'us-hi': 'Hawaï',
  uy: 'Uruguay',
  uz: 'Ouzbékistan',
  va: 'Vatican',
  vc: 'Saint-Vincent-et-les Grenadines',
  ve: 'Venezuela',
  vn: 'Vietnam',
  vu: 'Vanuatu',
  wf: 'Wallis-et-Futuna',
  ws: 'Samoa',
  xk: 'Kosovo',
  ye: 'Yémen',
  yt: 'Mayotte',
  za: 'Afrique du Sud',
  zm: 'Zambie',
  zw: 'Zimbabwe',
}

/** The flag without the set's round mask. */
function unmasked(code, svg) {
  const open = '<g mask="url(#a)">'
  const bare = svg.replace(/<mask id="a">.*?<\/mask>/s, '').replace(open, '<g>')
  if (!svg.includes(open) || /url\(|\bid=|<script|href=/.test(bare)) {
    console.error(`flag-icons: ${code} is not drawn like the others`)
    process.exit(1)
  }
  return bare
}

/** Written as Prettier would, so lint-staged leaves the files as they are. */
const written = async (file, text) =>
  prettier.format(text, {
    ...(await prettier.resolveConfig(join(root, file))),
    filepath: join(root, file),
  })

async function expected() {
  const pkg = join(root, PACKAGE)
  if (!existsSync(pkg)) {
    console.error(`flag-icons: ${PACKAGE} is missing, run pnpm install`)
    process.exit(1)
  }
  const codes = Object.keys(FLAGS).sort((a, b) =>
    FLAGS[a].localeCompare(FLAGS[b], 'fr'),
  )
  const drawings = new Map(
    codes.map((code) => {
      const path = join(pkg, 'flags', `${code}.svg`)
      if (!existsSync(path)) {
        console.error(`flag-icons: no flag ${code} in the set`)
        process.exit(1)
      }
      return [code, unmasked(code, readFileSync(path, 'utf8'))]
    }),
  )
  const { version } = JSON.parse(
    readFileSync(join(pkg, 'package.json'), 'utf8'),
  )
  const head = [
    `// Generated by scripts/flag-icons.mjs from circle-flags@${version} (MIT):`,
    '// never edit by hand, run `node scripts/flag-icons.mjs --write`.',
    '',
  ]
  const table = (value) =>
    codes.map(
      (code) => `  ${JSON.stringify(code)}: ${JSON.stringify(value(code))},`,
    )
  const texts = new Map([
    [
      LIST,
      [
        ...head,
        '/** Each flag’s country, in French and in alphabetical order, by code. */',
        'export const FLAG_NAMES = {',
        ...table((code) => FLAGS[code]),
        '} as const',
        '',
      ],
    ],
    [
      DRAWINGS,
      [
        ...head,
        '/** Each flag as a square drawing, by code: its badge cuts it round. */',
        'export const FLAG_DRAWINGS: Record<string, string> = {',
        ...table((code) => drawings.get(code)),
        '}',
        '',
      ],
    ],
  ])
  const files = new Map([
    [`${OUT_DIR}/${LICENCE}`, readFileSync(join(pkg, LICENCE), 'utf8')],
  ])
  for (const [code, svg] of drawings) files.set(`${OUT_DIR}/${code}.svg`, svg)
  for (const [file, lines] of texts)
    files.set(file, await written(file, lines.join('\n')))
  return { files, count: codes.length }
}

const mode = process.argv[2]
if (mode !== '--check' && mode !== '--write') {
  console.error('Usage: node scripts/flag-icons.mjs --check | --write')
  process.exit(2)
}
const { files, count } = await expected()
const outDir = join(root, OUT_DIR)
if (mode === '--write') {
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })
  for (const [file, text] of files) writeFileSync(join(root, file), text)
  console.log(`flag-icons: ${count} flags written`)
} else {
  const present = existsSync(outDir) ? readdirSync(outDir) : []
  const drift =
    present.some((name) => !files.has(`${OUT_DIR}/${name}`)) ||
    [...files].some(
      ([file, text]) =>
        !existsSync(join(root, file)) ||
        readFileSync(join(root, file), 'utf8') !== text,
    )
  if (drift) {
    console.error(
      'flag-icons: the flags differ from circle-flags, run node scripts/flag-icons.mjs --write',
    )
    process.exit(1)
  }
  console.log(`flag-icons: ${count} flags in step`)
}
