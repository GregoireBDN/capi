// The names of `securities-catalogue.mjs`, for people: each venue writes its
// own (« Apple Inc. Registered Shares o.N. », « APPLE INC », « APPLE »), and
// the catalogue keeps one (« Apple »).

/** Euronext Paris, Growth and Access. */
const PARIS = ['XPAR', 'ALXP', 'XMLI']
/** Traded on that many venues, a share or a fund is one a broker has. */
const VENUES_MIN = { E: 15, C: 20 }

/** Shares and funds listed in Paris, and the widely traded ones elsewhere. */
export function isKept({ isin, cfi, names }) {
  // « EY » are structured products, « CE » the funds traded on an exchange.
  if (cfi.startsWith('EY') || !/^(E|CE)/.test(cfi)) return false
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false
  return (
    PARIS.some((venue) => names.has(venue)) || names.size >= VENUES_MIN[cfi[0]]
  )
}

/** Where the words about the share itself begin, after the company's name. */
const ABOUT_THE_SHARE = new RegExp(
  String.raw`[\s,(]+(?:` +
    [
      String.raw`(?:Registered|Reg|Inhaber|Inh|Namens|Nam|Namn|Navne|Vink|Aandelen|Actions|Act|Acciones|Acc|Azioni|Aktier|Aktie|Aktien|Bearer|Shares|Shs|Sh|Ordinary|Ord|Port|Porteur|Stamm|Stammaktien|Vorzugs|Vorzugsaktien|Vz|Certificaten|Cert|Parts|Common|Com|Class|Cl|Sponsored|Spons?|Unsp|ADRs?|ADS|GDR|Reg\.S|CVA|Cap|Nom|Inhaber-Aktien|Namens-Aktien)\b`,
      String.raw`(?:DL|EO|SF|SK|DK|NK|LS|YN|HD|CD|AD|ZY|KR|RC|IS|EUR|USD|GBP|CHF)\s?-?[,.]?\d`,
      String.raw`o\.\s?N\b`,
    ].join('|') +
    String.raw`).*$`,
  'i',
)

/** What a company is in law, at the end of its name. */
const LEGAL_FORM =
  /[\s,]+(?:Inc|INC|Incorporated|Corp|CORP|Corporation|CORPORATION|Co|CO|Cos|Company|COMPANY|Ltd|LTD|Limited|LIMITED|PLC|Plc|plc|SE|S\.E|SA|S\.A|S\.A\.S|SCA|S\.C\.A|SAS|NV|N\.V|AG|KGaA|KGAA|SpA|SPA|S\.p\.A|S\.P\.A|S\.A\.\/N\.V|Aktiengesellschaft|Abp|AB|ASA|A\/S|AS|Oyj|OYJ|Oy|LLC|LP|The|THE|\(The\)|\(publ\)|publ)\.?$/

function companyName(written) {
  let name = written
    // Some venues write it straight after the name: « AGInhaber-Aktien ».
    .replace(/(?:Inhaber|Namens)-?aktien.*$/i, '')
    .replace(ABOUT_THE_SHARE, '')
    .replace(/\s+(?:AG|SE) & Co\b.*$/, '')
    .trim()
  for (;;) {
    const shorter = name.replace(LEGAL_FORM, '').replace(/[\s,-]+$/, '')
    // « Deere & Co » keeps it: « Deere & » is no name.
    if (shorter === name || shorter.length < 2 || shorter.endsWith('&')) break
    name = shorter
  }
  return name
}

const keyOf = (name) =>
  name
    .normalize('NFD')
    .replace(/[^A-Za-z0-9]/g, '')
    .toLowerCase()

const isCapitals = (name) => !/[a-z]{2}/.test(name)

/** Little words written small, and the ones the next rule would not know. */
const SMALL = new Set(
  'DE DU DES LA LE LES ET EN AU AUX SUR D L THE OF AND FOR'.split(' '),
)

/** « HYDROGENE DE FRANCE » → « Hydrogene de France »; « BNP » stays. */
function lowered(name) {
  if (!isCapitals(name) || /^\S{1,4}$/.test(name)) return name
  return name
    .split(' ')
    .map((word, at) => {
      if (at > 0 && SMALL.has(word)) return word.toLowerCase()
      const short = word.replace(/[^A-Z]/g, '').length <= 3
      if (/[\d.&]/.test(word) || (short && !SMALL.has(word))) return word
      return word.replace(
        /[A-Z]+/g,
        (part) => part[0] + part.slice(1).toLowerCase(),
      )
    })
    .join(' ')
}

/** Each thing of `list` with how often it comes, the most often first. */
const counted = (list) => {
  const counts = new Map()
  for (const one of list) counts.set(one, (counts.get(one) ?? 0) + 1)
  return [...counts].sort(
    ([a, times], [b, others]) => others - times || (a < b ? -1 : 1),
  )
}

/** The name most venues agree on, in the writing that is not all capitals. */
function mostWritten(written, key = counted(written.map(keyOf))[0][0]) {
  const same = counted(written.filter((name) => keyOf(name) === key))
  const [name] = same.find(([one]) => !isCapitals(one)) ?? same[0]
  return lowered(name)
}

/** The regional banks, whose shares Paris abridges. */
const regional = (name) =>
  / CCI$/.test(name)
    ? name.replace(/^(?:Crcam|CRCAM|CA|C\.A\.)\s/, 'Crédit Agricole ')
    : name

export function shareName({ isin, cfi, names }) {
  const written = [...names.values()].map(companyName).filter(Boolean)
  // A company of Paris has the name Paris gives it, in anyone's writing.
  const home = PARIS.map((venue) => names.get(venue)).find(Boolean)
  const name = home
    ? regional(mostWritten(written, keyOf(companyName(home))))
    : mostWritten(written)
  if (cfi.startsWith('ED') && isin.startsWith('US')) return `${name} ADR`
  return cfi.startsWith('EP') ? `${name} préférentielle` : name
}

/** The fund as its house names it, and not as a venue abridges it. */
const isWholeFundName = (name) =>
  /\bETF\b/i.test(name) &&
  !/\b(?:CMN|Anteilsklasse|Reg|Registered|Inhaber|Inh|Namens|Nam|Shs|Shares|Act|Actions|Ant|Anteile|Port|Porteur|oN)\b|U\.\s?E|o\.N/i.test(
    name,
  )

/** Houses and indices as they write themselves. */
const WRITTEN = [
  ['iShares', /\bishares\b/gi],
  ['iBonds', /\bibonds\b/gi],
  ['WisdomTree', /\bwisdomtree\b/gi],
  ['JPMorgan', /\bjpmorgan\b/gi],
  ['Amundi', /\bAMUNDI\b/g],
  ['MSCI', /\bMsci\b/g],
  ['ICAV', /\bIcav\b/g],
]

export function fundName({ names }) {
  const written = [...names.values()]
  const whole = written.filter(isWholeFundName)
  const name = mostWritten(whole.length > 0 ? whole : written)
  // Every one of them is a UCITS fund and an ETF, which the rows say under
  // the name; what it does with its income is said without brackets, which
  // the rows leave out.
  const short = name
    .replace(/\s*\bUCITS\b\s*/gi, ' ')
    .replace(/\s*\bCMN (?:Class|Series) ETF\b/gi, '')
    .replace(/\s*\bETFs?\b(?! Securities)/gi, ' ')
    .replace(/^(?:SS|State Street) SPDR\b/i, 'SPDR')
    .replace(/\((Acc|Dist|Dis|Inc|C|D)\)/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim()
  return WRITTEN.reduce((text, [good, any]) => text.replace(any, good), short)
}

const classOf = ({ names }) =>
  [...names.values()]
    .map((name) => /\b(?:Cl(?:ass)?\.?|INC)\s?-?\s?([A-C])\b/i.exec(name)?.[1])
    .find(Boolean)

/**
 * Two securities never share a name: the classes of a same company take their
 * letter (« Alphabet A »), and what is still alike leaves the most traded one.
 */
export function withoutTwins(securities) {
  const count = new Map()
  for (const { name } of securities)
    count.set(keyOf(name), (count.get(keyOf(name)) ?? 0) + 1)
  const named = securities.map((one) => {
    const letter = count.get(keyOf(one.name)) > 1 && classOf(one)
    return letter
      ? { ...one, name: `${one.name} ${letter.toUpperCase()}` }
      : one
  })
  const best = new Map()
  for (const one of named) {
    const other = best.get(keyOf(one.name))
    if (!other || one.names.size > other.names.size)
      best.set(keyOf(one.name), one)
  }
  return [...best.values()]
}
