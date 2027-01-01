#!/usr/bin/env node
// The shares and funds Capi finds by name (#1955): read from FIRDS, the public
// register of the instruments traded in Europe that ESMA publishes each week
// (https://www.esma.europa.eu, reuse allowed when the source is acknowledged;
// ESMA does not endorse this use), sorted, renamed for people, and written to
// `catalogue.gen.ts`. Nothing is asked at run time: run it by hand now and then
// (`--write`), look at the difference, commit it. It needs curl, unzip and
// access to registers.esma.europa.eu and firds.esma.europa.eu.
// Kept: every share and fund of the Paris markets, and elsewhere those traded
// on enough venues for a French broker to have them. The first ones are the
// most traded: the search shows them in that order.
// Usage: node scripts/securities-catalogue.mjs --write [folder of the zips]
import { execFileSync, spawn } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  fundName,
  isKept,
  shareName,
  withoutTwins,
} from './securities-names.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = 'apps/api/src/positions/catalogue/catalogue.gen.ts'
const REGISTER =
  'https://registers.esma.europa.eu/solr/esma_registers_firds_files/select'
/** The files of a week: C the funds, E the shares. */
const FULL_FILE = /^FULINS_([CE])_(\d{8})_\d+of\d+\.zip$/

const curl = (args) =>
  execFileSync('curl', ['-sSfL', '--max-time', '300', ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })

/** The latest full files of the register, put in `folder`. */
function download(folder) {
  const since = new Date(Date.now() - 15 * 86_400_000).toISOString()
  const query = new URLSearchParams({
    q: '*',
    fq: `publication_date:[${since} TO NOW]`,
    wt: 'json',
    rows: '1000',
  })
  const files = JSON.parse(curl([`${REGISTER}?${query}`]))
    .response.docs.map((doc) => ({
      name: doc.file_name,
      link: doc.download_link,
      day: FULL_FILE.exec(doc.file_name)?.[2],
    }))
    .filter((file) => file.day)
  const latest = files
    .map((file) => file.day)
    .sort()
    .at(-1)
  for (const { name, link, day } of files) {
    if (day === latest) curl(['-o', join(folder, name), link])
  }
}

/** What the first `<name>` of the record holds. */
function tag(record, name) {
  const from = record.indexOf(`<${name}>`)
  if (from < 0) return ''
  const start = from + name.length + 2
  return record.slice(start, record.indexOf('<', start))
}

const unescaped = (text) =>
  text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&apos;', "'")
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim()

/** Adds one listing (an instrument on a venue) to what is known of it. */
function add(instruments, record, today) {
  const ended = tag(record, 'TermntnDt')
  if (ended && ended.slice(0, 10) < today) return
  const isin = tag(record, 'Id')
  const venue = /<TradgVnRltdAttrbts>\s*<Id>([^<]*)</.exec(record)?.[1]
  const one = instruments.get(isin) ?? {
    isin,
    cfi: tag(record, 'ClssfctnTp'),
    names: new Map(),
  }
  one.names.set(venue, unescaped(tag(record, 'FullNm')))
  instruments.set(isin, one)
}

/** Reads one zip as it is unpacked: its XML is too long for one string. */
async function read(instruments, file, today) {
  const unzip = spawn('unzip', ['-p', file], {
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  unzip.stdout.setEncoding('utf8')
  let rest = ''
  for await (const chunk of unzip.stdout) {
    const records = (rest + chunk).split('</RefData>')
    rest = records.pop()
    for (const record of records) add(instruments, record, today)
  }
}

async function main([mode, given]) {
  if (mode !== '--write') {
    throw new Error('Usage: securities-catalogue.mjs --write [folder]')
  }
  const folder = given ?? mkdtempSync(join(tmpdir(), 'firds-'))
  if (!given) download(folder)
  else if (!existsSync(folder)) mkdirSync(folder)
  const files = readdirSync(folder).filter((name) => FULL_FILE.test(name))
  const day = FULL_FILE.exec(files[0] ?? '')?.[2]
  if (!day) throw new Error(`No FIRDS file in ${folder}`)
  const today = day.replace(/(....)(..)(..)/, '$1-$2-$3')

  const instruments = new Map()
  for (const file of files) await read(instruments, join(folder, file), today)
  const kept = [...instruments.values()].filter(isKept).map((one) => ({
    ...one,
    name: one.cfi.startsWith('C') ? fundName(one) : shareName(one),
  }))
  const lines = withoutTwins(kept)
    .sort((a, b) => b.names.size - a.names.size || (a.isin < b.isin ? -1 : 1))
    .map(
      ({ isin, name, cfi }) =>
        `${isin}||${name}${cfi.startsWith('C') ? '|ETF' : ''}`,
    )
  writeFileSync(
    join(root, OUT),
    `// Written by \`scripts/securities-catalogue.mjs\`: never by hand.

/**
 * Shares and funds, one a line, the most traded first: \`ISIN|ticker|name\`,
 * and \`ETF\` at the end for a fund.
 * Made from ESMA's FIRDS register of ${today}, names shortened (source: ESMA,
 * https://www.esma.europa.eu). ESMA does not endorse this publication and is
 * not liable for it.
 */
export const CATALOGUE = \`
${lines.join('\n')}
\`
`,
  )
  console.log(`${lines.length} shares and funds of ${today} in ${OUT}`)
}

await main(process.argv.slice(2))
