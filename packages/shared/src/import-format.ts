/**
 * The format given to a CSV no reader knows (#431, ADR 0007), for the web
 * and the phone: which column is which, how its dates and amounts are
 * written, what is still missing and what is saved. A saved format changed
 * later (#433) starts from its stored columns.
 */

export type CsvDateFormat =
  | 'dd/mm/yyyy'
  | 'yyyy-mm-dd'
  | 'dd-mm-yyyy'
  | 'dd.mm.yyyy'
  | 'dd/mm/yy'
  | 'mm/dd/yyyy'
export type CsvEncoding = 'utf-8' | 'windows-1252'
export type DecimalSeparator = ',' | '.'
/** Column separator (`\t` for a tab). */
export type CsvDelimiter = ';' | ',' | '\t'

/** A date format, shown by the last day of a year written in it. */
export const DATE_FORMAT_LABEL: Record<CsvDateFormat, string> = {
  'dd/mm/yyyy': '31/12/2026',
  'yyyy-mm-dd': '2026-12-31',
  'dd-mm-yyyy': '31-12-2026',
  'dd.mm.yyyy': '31.12.2026',
  'dd/mm/yy': '31/12/26',
  'mm/dd/yyyy': '12/31/2026',
}

export const ENCODING_LABEL: Record<CsvEncoding, string> = {
  'utf-8': 'UTF-8',
  'windows-1252': 'Windows',
}

/** A decimal separator, shown by an amount written with it. */
export const DECIMAL_LABEL: Record<DecimalSeparator, string> = {
  ',': '1 234,56',
  '.': '1,234.56',
}

/** One signed column, or a debit column and a credit one. */
export type AmountMode = 'amount' | 'debitCredit'

/** What a column of the file can be. */
export type FormatField =
  | 'date'
  | 'label'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'balance'
  | 'valueDate'

/** The file's header chosen for each field; empty: none. */
export type FormatMapping = Record<FormatField, string>

export const FORMAT_FIELD_LABEL: Record<FormatField, string> = {
  date: 'Date',
  label: 'Libellé',
  amount: 'Montant',
  debit: 'Débit',
  credit: 'Crédit',
  balance: 'Solde',
  valueDate: 'Date de valeur',
}

/** The fields a format may go without. */
export const OPTIONAL_FIELDS: readonly FormatField[] = ['balance', 'valueDate']

/** What the rules read of the API's look at a file. */
export interface CsvInspection {
  encoding: CsvEncoding
  delimiter: CsvDelimiter
  headers: string[]
  sample: string[][]
  suggestion: {
    decimalSeparator: DecimalSeparator
    dateFormat: CsvDateFormat | null
    columns: Partial<Record<FormatField, string>>
  }
}

/** What the rules read of a saved format. */
export interface SavedFormat {
  name: string
  encoding: CsvEncoding
  decimalSeparator: DecimalSeparator
  dateFormat: CsvDateFormat
  /** Each field's column, as the API keys a header. */
  columns: Record<string, string>
}

/** A format as it is typed. */
export interface FormatDraft {
  name: string
  mode: AmountMode
  mapping: FormatMapping
  dateFormat: CsvDateFormat
  decimal: DecimalSeparator
  encoding: CsvEncoding
}

/** Header name as the API keys it (lower case, no accents, `_` as space). */
export function headerKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .trim()
}

/** The file's header names of a saved format's stored columns. */
function savedColumns(
  saved: SavedFormat,
  headers: readonly string[],
): Partial<Record<FormatField, string>> {
  const byKey = new Map(headers.map((header) => [headerKey(header), header]))
  return Object.fromEntries(
    Object.entries(saved.columns).map(([field, key]) => [
      field,
      byKey.get(key) ?? '',
    ]),
  )
}

/** The columns known so far; two amount columns when only those are. */
function startMapping(
  guessed: Partial<Record<FormatField, string>>,
): Pick<FormatDraft, 'mode' | 'mapping'> {
  const of = (field: FormatField) => guessed[field] ?? ''
  return {
    mode:
      of('debit') !== '' && of('credit') !== '' && of('amount') === ''
        ? 'debitCredit'
        : 'amount',
    mapping: {
      date: of('date'),
      label: of('label'),
      amount: of('amount'),
      debit: of('debit'),
      credit: of('credit'),
      balance: of('balance'),
      valueDate: of('valueDate'),
    },
  }
}

/**
 * What the form starts from: the saved format being changed, else the API's
 * guesses and the name proposed (the account's bank).
 */
export function startFormat(
  inspection: CsvInspection,
  from: { saved?: SavedFormat; defaultName?: string } = {},
): FormatDraft {
  const { saved, defaultName = '' } = from
  const { suggestion, headers } = inspection
  const guessed = saved ? savedColumns(saved, headers) : suggestion.columns
  return {
    name: saved?.name ?? defaultName,
    ...startMapping(guessed),
    dateFormat: saved?.dateFormat ?? suggestion.dateFormat ?? 'dd/mm/yyyy',
    decimal: saved?.decimalSeparator ?? suggestion.decimalSeparator,
    encoding: saved?.encoding ?? inspection.encoding,
  }
}

/** The amount's fields of a mode: one column, or two. */
export const amountFields = (mode: AmountMode): FormatField[] =>
  mode === 'amount' ? ['amount'] : ['debit', 'credit']

/** The fields the form asks, in its order. */
export const formatFields = (mode: AmountMode): FormatField[] => [
  'date',
  'label',
  ...amountFields(mode),
  ...OPTIONAL_FIELDS,
]

/** Why the format cannot be saved yet, in French; null once it can. */
export function formatInvalid(draft: FormatDraft): string | null {
  const { mapping, mode } = draft
  if (draft.name.trim() === '') return 'Donnez un nom à ce format.'
  const required: FormatField[] = ['date', 'label', ...amountFields(mode)]
  if (required.some((field) => mapping[field] === '')) {
    return 'Choisissez la date, le libellé et le montant.'
  }
  const chosen = formatFields(mode)
    .map((field) => mapping[field])
    .filter((column) => column !== '')
  if (new Set(chosen).size !== chosen.length) {
    return 'Une même colonne est choisie deux fois.'
  }
  return null
}

/** What is saved: the file's own headers, the columns of the mode chosen. */
export function formatBody(draft: FormatDraft, inspection: CsvInspection) {
  const { mapping, mode } = draft
  const optional = (value: string) => (value === '' ? undefined : value)
  return {
    name: draft.name.trim(),
    headers: inspection.headers,
    encoding: draft.encoding,
    delimiter: inspection.delimiter,
    decimalSeparator: draft.decimal,
    dateFormat: draft.dateFormat,
    columns: {
      date: mapping.date,
      label: mapping.label,
      ...(mode === 'amount'
        ? { amount: mapping.amount }
        : { debit: mapping.debit, credit: mapping.credit }),
      balance: optional(mapping.balance),
      valueDate: optional(mapping.valueDate),
    },
  }
}

/** What the first line of the file holds in a column, to tell them apart. */
export function sampleOf(inspection: CsvInspection, header: string): string {
  const at = inspection.headers.indexOf(header)
  return at < 0 ? '' : (inspection.sample[0]?.[at] ?? '').trim()
}
