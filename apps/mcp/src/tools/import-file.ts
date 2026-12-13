/** The statement file of preview_bank_import: read from disk or sent as text (#103). */
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join } from 'node:path'
import { ToolInputError } from './tool.js'

/** Same limit as the API (`IMPORT_FILE_MAX_BYTES`). */
export const IMPORT_FILE_MAX_BYTES = 5 * 1024 * 1024
export const FILE_NAME_MAX = 255
export const DEFAULT_FILE_NAME = 'releve.csv'
const UTF8_BOM = Buffer.from([0xef, 0xbb, 0xbf])

/**
 * The standard cash format (docs/domain/import-formats.md), what Claude
 * converts any statement into. One description of it for the MCP: the
 * « Format non reconnu » error and the tool descriptions are built from it,
 * and `skill.test.ts` checks that the Skill's guide (`import-releve.md`) and
 * the domain doc say the same (#533).
 */
export const STANDARD_FORMAT = {
  required: ['date', 'amount', 'label'],
  optional: ['balance', 'value_date'],
  /** The header Claude writes: the required columns and the balance. */
  header: 'date;amount;label;balance',
  dateLayout: 'YYYY-MM-DD',
  decimalMarks: ['.', ','],
  /** Separators detected on the header line (tab written `tab`). */
  separators: [';', ',', 'tab'],
  encoding: 'UTF-8',
} as const

/** The format in one sentence, told in the « Format non reconnu » error. The
 * tool description only names it; the method lives in the Capi skill (#497). */
export const STANDARD_FORMAT_HELP = `Standard format: a header line \`${STANDARD_FORMAT.header}\` (${STANDARD_FORMAT.optional.map((c) => `${c} optional`).join(', ')}; columns in any order, unknown ones are listed and ignored), dates ${STANDARD_FORMAT.dateLayout}, amounts signed in euros (negative = money out, ${STANDARD_FORMAT.decimalMarks.map((m) => `\`${m}\``).join(' or ')} as decimal mark, no thousands separator but a space), one line per bank operation as printed, ${STANDARD_FORMAT.encoding}, ${STANDARD_FORMAT.separators.map((c) => (c === 'tab' ? 'or tab' : `\`${c}\``)).join(' ')} as separator (quote a label holding the separator).`

/** `~/x.csv` → absolute path in the owner's home. */
function expandHome(path: string): string {
  if (path === '~') return homedir()
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path
}

/**
 * Reads the export from the owner's machine (the server runs locally over
 * stdio): an absolute path to a `.csv` file of at most 5 MB, sent as is
 * (Windows-1252 for a CIC export).
 */
export async function readExport(
  rawPath: string,
): Promise<{ bytes: Buffer; fileName: string }> {
  const path = expandHome(rawPath.trim())
  if (!isAbsolute(path)) {
    throw new ToolInputError(
      `Chemin « ${rawPath} » non absolu : donnez le chemin complet du fichier (ex. /Users/…/Téléchargements/releve.csv ou ~/Downloads/releve.csv).`,
    )
  }
  if (extname(path).toLowerCase() !== '.csv') {
    throw new ToolInputError(
      `« ${basename(path)} » n'est pas un fichier .csv : seul un CSV s'importe (l'export CIC, ou un relevé converti au format standard et donné dans content).`,
    )
  }
  let size: number
  try {
    const info = await stat(path)
    if (!info.isFile()) {
      throw new ToolInputError(`« ${rawPath} » n'est pas un fichier.`)
    }
    size = info.size
  } catch (error) {
    if (error instanceof ToolInputError) throw error
    throw fileError(error, rawPath)
  }
  if (size === 0)
    throw new ToolInputError(`Le fichier « ${rawPath} » est vide.`)
  if (size > IMPORT_FILE_MAX_BYTES) {
    throw new ToolInputError(
      `Le fichier « ${rawPath} » dépasse 5 Mo : un relevé fait quelques centaines de Ko. Vérifiez le fichier.`,
    )
  }
  try {
    return { bytes: await readFile(path), fileName: basename(path) }
  } catch (error) {
    throw fileError(error, rawPath)
  }
}

function fileError(error: unknown, rawPath: string): ToolInputError {
  const code = (error as { code?: unknown } | null)?.code
  switch (code) {
    case 'ENOENT':
    case 'ENOTDIR':
      return new ToolInputError(`Fichier introuvable : « ${rawPath} ».`)
    case 'EACCES':
    case 'EPERM':
      return new ToolInputError(
        `Lecture refusée pour « ${rawPath} » : le serveur MCP n'a pas accès à ce fichier.`,
      )
    default:
      return new ToolInputError(`Impossible de lire « ${rawPath} ».`)
  }
}

/**
 * CSV text passed by Claude: sent as UTF-8 with a BOM, which every reader of
 * the API takes as UTF-8 (the CIC one assumes Windows-1252 otherwise). The dedupe hash
 * is computed on the parsed rows, so the bytes' encoding doesn't matter.
 */
export function encodeContent(content: string): Buffer {
  const text = content.replace(/^﻿/, '')
  if (text.trim() === '') throw new ToolInputError('Le contenu CSV est vide.')
  const bytes = Buffer.concat([UTF8_BOM, Buffer.from(text, 'utf8')])
  if (bytes.length > IMPORT_FILE_MAX_BYTES) {
    throw new ToolInputError('Le contenu dépasse 5 Mo.')
  }
  return bytes
}

export function cleanFileName(
  name: string | undefined,
  fallback: string,
): string {
  const base = name?.split(/[\\/]/).pop()?.trim()
  return (base || fallback).slice(0, FILE_NAME_MAX)
}
