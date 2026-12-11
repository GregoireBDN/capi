/**
 * `file_document` (#794, epic #788): keeps the original PDF the owner gave
 * Claude (a statement, a payslip) in Capi's document vault (#789). The API
 * seals it to the owner's public key (`POST /api/documents`, the only vault
 * route a `write` token reaches), so it works while the vault is locked and
 * nothing a token holds can open it again. **No tool lists, reads or
 * downloads a vault document**: the owner opens it in the app after a fresh
 * sign-in. Without `confirm` the tool only checks the file and shows where it
 * will go; with `confirm: true` it files it once (the same PDF filed twice is
 * found and dropped at the next unlock). The PDF is never logged, nor its
 * path or title.
 */
import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, extname, isAbsolute, join } from 'node:path'
import { z } from 'zod'
import { ApiError, type ApiClient } from '../api/client.js'
import { unlessModuleOff } from '../api/modules.js'
import type {
  AccountDto,
  DocumentKind,
  FiledDocumentDto,
  RecurringItemDto,
} from '../api/types.js'
import { frenchDate, frenchMonth, thirdParty } from '../format.js'
import { listAccounts, MONTH_PATTERN, pickAccount } from './lookup.js'
import { pickRecurring } from './sensitive-writes.js'
import { defineTool, ToolInputError } from './tool.js'
import { confirmSchema, PREVIEW_FOOTER, PREVIEW_HEADER } from './write.js'

/** Same limit as the API (`DOCUMENT_MAX_BYTES`). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
/**
 * Base64 text sent by Claude: the remote adapter takes 8 MB bodies (#832),
 * so about a 5 MB PDF, plenty for a statement or a payslip.
 */
export const DOCUMENT_BASE64_MAX = 7 * 1024 * 1024
/** Same limit as the API (`DOCUMENT_TITLE_MAX`). */
export const DOCUMENT_TITLE_MAX = 120

const KINDS = ['bank_statement', 'payslip', 'other', 'cancellation'] as const

const KIND_LABEL: Record<DocumentKind, string> = {
  bank_statement: 'relevé bancaire',
  payslip: 'fiche de paie',
  other: 'autre document',
  // Filed from the app on an operation (#889), never by the MCP.
  receipt: 'justificatif',
  cancellation: 'preuve de résiliation',
}

/** `%PDF-` within the first 1 KB, like the API. */
function looksLikePdf(bytes: Buffer): boolean {
  return bytes.subarray(0, 1024).includes('%PDF-')
}

function expandHome(path: string): string {
  if (path === '~') return homedir()
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path
}

/** Reads the PDF on the owner's machine (local server only). */
async function readPdf(rawPath: string): Promise<Buffer> {
  const path = expandHome(rawPath.trim())
  if (!isAbsolute(path)) {
    throw new ToolInputError(
      `Chemin « ${rawPath} » non absolu : donnez le chemin complet du PDF (ex. ~/Downloads/fiche.pdf).`,
    )
  }
  if (extname(path).toLowerCase() !== '.pdf') {
    throw new ToolInputError(
      `« ${basename(path)} » n'est pas un fichier .pdf : seul un PDF se range dans le coffre.`,
    )
  }
  try {
    const info = await stat(path)
    if (!info.isFile())
      throw new ToolInputError(`« ${rawPath} » n'est pas un fichier.`)
    if (info.size > DOCUMENT_MAX_BYTES) {
      throw new ToolInputError(`Le fichier « ${rawPath} » dépasse 10 Mo.`)
    }
    return await readFile(path)
  } catch (error) {
    if (error instanceof ToolInputError) throw error
    const code = (error as { code?: unknown } | null)?.code
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ToolInputError(`Fichier introuvable : « ${rawPath} ».`)
    }
    throw new ToolInputError(`Impossible de lire « ${rawPath} ».`)
  }
}

function decodeBase64(text: string): Buffer {
  const compact = text.replace(/^data:[^,]*,/, '').replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(compact) || compact.length === 0) {
    throw new ToolInputError(
      'contentBase64 n’est pas du base64 valide : envoyez le PDF entier encodé en base64.',
    )
  }
  return Buffer.from(compact, 'base64')
}

function lastDay(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const day = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

function sizeText(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`
}

export const fileDocumentTool = defineTool({
  name: 'file_document',
  title: 'Ranger un PDF dans le coffre-fort',
  description:
    'Keep a PDF in Capi’s vault, sealed for the owner: no tool reads it. Method: Capi skill, « document ».',
  write: { idempotent: true },
  inputSchema: {
    kind: z.enum(KINDS),
    title: z
      .string()
      .min(1)
      .max(DOCUMENT_TITLE_MAX)
      .describe('e.g. "Fiche de paie novembre 2026"; no amount'),
    account: z.string().max(100).optional(),
    subscription: z.string().max(100).optional(),
    month: z.string().regex(MONTH_PATTERN).optional().describe('Month covered'),
    filePath: z.string().max(4096).optional(),
    contentBase64: z.string().max(DOCUMENT_BASE64_MAX).optional(),
    confirm: confirmSchema,
  },
  async run({ api, remote }, args) {
    if (remote && args.filePath !== undefined) {
      throw new ToolInputError(
        'Connexion à distance : le serveur ne lit aucun fichier. Donnez le PDF encodé en base64 dans contentBase64.',
      )
    }
    if ((args.filePath === undefined) === (args.contentBase64 === undefined)) {
      throw new ToolInputError(
        'Donnez soit filePath (chemin du PDF), soit contentBase64 (le PDF en base64), pas les deux.',
      )
    }
    const periodStart = args.month !== undefined ? `${args.month}-01` : null
    const periodEnd = args.month !== undefined ? lastDay(args.month) : null
    const title = args.title.trim().replace(/\s+/g, ' ')
    if (!title) throw new ToolInputError('Donnez un titre.')

    const bytes =
      args.filePath !== undefined
        ? await readPdf(args.filePath)
        : decodeBase64(args.contentBase64 ?? '')
    if (bytes.length === 0 || !looksLikePdf(bytes)) {
      throw new ToolInputError(
        'Ce n’est pas un PDF (il doit commencer par %PDF-). Rien n’a été rangé.',
      )
    }
    if (bytes.length > DOCUMENT_MAX_BYTES) {
      throw new ToolInputError('Le PDF dépasse 10 Mo. Rien n’a été rangé.')
    }

    // #948: a cancellation proof goes on its subscription, and only it.
    if ((args.kind === 'cancellation') !== (args.subscription !== undefined)) {
      throw new ToolInputError(
        'Une preuve de résiliation (kind cancellation) se range avec subscription, et seulement elle.',
      )
    }
    let account: AccountDto | null = null
    if (args.account !== undefined) {
      account = pickAccount(await listAccounts(api), args.account)
    }
    const subscription: RecurringItemDto | null =
      args.subscription !== undefined
        ? pickRecurring(await subscriptionsOf(api), args.subscription)
        : null
    const where = [
      `- ${KIND_LABEL[args.kind]} · « ${title} » · ${sizeText(bytes.length)}`,
      account ? `- Compte : ${account.name}` : null,
      subscription
        ? `- Abonnement : ${thirdParty(subscription.name)}${subscription.endedOn ? ` (résilié le ${frenchDate(subscription.endedOn)})` : ''}${subscription.cancellationProofId ? ' · remplace sa preuve, gardée dans le coffre' : ''}`
        : null,
      args.month !== undefined ? `- Mois : ${frenchMonth(args.month)}` : null,
    ].filter((line): line is string => line !== null)

    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        'Rangement dans le coffre-fort de Capi :',
        ...where,
        'Le PDF est chiffré pour le propriétaire seul : ni Capi ni Claude ne pourront le relire ; il l’ouvre dans Capi › Documents après s’être identifié.',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    const form = new FormData()
    form.append('kind', args.kind)
    form.append('title', title)
    if (account) form.append('accountId', account.id)
    if (subscription) form.append('recurringItemId', subscription.id)
    if (periodStart && periodEnd) {
      form.append('periodStart', periodStart)
      form.append('periodEnd', periodEnd)
    }
    form.append(
      'file',
      new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }),
      'document.pdf',
    )
    let filed: FiledDocumentDto
    try {
      filed = await api.upload<FiledDocumentDto>('/api/documents', form)
    } catch (error) {
      // From a token, only an owner with no key pair yet (made at their
      // first password sign-in) is refused with 423.
      if (error instanceof ApiError && error.status === 423) {
        throw new ToolInputError(
          'Le coffre-fort n’est pas encore prêt : le propriétaire doit d’abord se connecter une fois à Capi avec son mot de passe. Rien n’a été rangé.',
        )
      }
      if (error instanceof ApiError && error.status === 413) {
        throw new ToolInputError(
          'Le coffre-fort est plein (1 Go) ou le PDF trop gros. Rien n’a été rangé.',
        )
      }
      throw error
    }
    return [
      filed.duplicate
        ? 'Ce PDF était déjà dans le coffre-fort : rien de nouveau rangé.'
        : 'PDF rangé dans le coffre-fort, chiffré pour le propriétaire seul.',
      ...where,
      'Il le retrouve dans Capi › Documents. Claude ne peut ni le lister ni le relire ; supprimer ou renommer se fait dans l’application.',
    ].join('\n')
  },
})

/** The subscriptions, or an explanation when their module is off (#982). */
async function subscriptionsOf(api: ApiClient): Promise<RecurringItemDto[]> {
  const items = await api
    .get<RecurringItemDto[]>('/api/recurring')
    .catch(unlessModuleOff(null))
  if (items) return items
  throw new ToolInputError(
    'Le module Abonnements est coupé dans Capi (Réglages › Modules) : rangez ce document sans abonnement.',
  )
}
