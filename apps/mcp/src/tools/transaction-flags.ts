/** mark_one_off and set_transaction_note (#77): flags and notes on transactions. */
import { z } from 'zod'
import { thirdParty } from '../format.js'
import { UUID_PATTERN } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'
import {
  confirmSchema,
  loadTransactions,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionIdsSchema,
  transactionRef,
  updateTransactions,
} from './write.js'

const NOTE_MAX = 2000

export const markOneOffTool = defineTool({
  name: 'mark_one_off',
  title: 'Marquer comme exceptionnel',
  description:
    'Mark transactions (by id) as one-off (exceptional, left out of averages and recurring detection), or back to regular with oneOff: false. Only those not already in that state change.',
  write: { idempotent: true },
  inputSchema: {
    ids: transactionIdsSchema,
    oneOff: z
      .boolean()
      .optional()
      .describe('Default true. false = back to a regular transaction.'),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const value = args.oneOff ?? true
    const transactions = await loadTransactions(api, args.ids)
    const changing = transactions.filter((t) => t.isOneOff !== value)
    const state = value ? 'exceptionnelle(s)' : 'régulière(s)'
    const skipped = transactions.length - changing.length
    const skippedLine =
      skipped > 0 ? [`Déjà ${state}, rien à faire : ${skipped}.`] : []
    if (changing.length === 0) {
      return `Rien à modifier : déjà ${state}.`
    }
    const lines = changing.map((t) => `- ${transactionRef(t)}`)
    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        `${changing.length} opération(s) deviendraient ${state} :`,
        ...lines,
        ...skippedLine,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }
    const ids = changing.map((t) => t.id)
    await updateTransactions(api, ids, { isOneOff: value })
    return [
      `${changing.length} opération(s) maintenant ${state} :`,
      ...lines,
      ...skippedLine,
      '',
      `Pour annuler : mark_one_off ids ${JSON.stringify(ids)}, oneOff ${!value}, confirm: true.`,
    ].join('\n')
  },
})

export const setTransactionNoteTool = defineTool({
  name: 'set_transaction_note',
  title: 'Annoter une opération',
  description:
    'Set (replace) the note of one transaction, or clear it with an empty note. The preview shows the current and new note; the same text changes nothing.',
  write: { idempotent: true },
  inputSchema: {
    id: z
      .string()
      .regex(UUID_PATTERN)
      .describe('Transaction id (from search_transactions or review_queue).'),
    note: z
      .string()
      .trim()
      .max(NOTE_MAX)
      .describe('New note (replaces the current one); "" clears it.'),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const [t] = await loadTransactions(api, [args.id])
    if (!t) throw new ToolInputError('Opération introuvable.')
    const next = args.note || null
    const current = t.note ?? null
    const show = (note: string | null) => (note ? thirdParty(note) : '(aucune)')
    if (current === next) {
      return `Rien à modifier : la note de ${transactionRef(t)} est déjà ${show(current)}.`
    }
    const lines = [
      `- ${transactionRef(t)}`,
      `- Note actuelle : ${show(current)}`,
      `- Nouvelle note : ${show(next)}`,
    ]
    if (args.confirm !== true) {
      return [PREVIEW_HEADER, ...lines, '', PREVIEW_FOOTER].join('\n')
    }
    await api.send('PATCH', `/api/transactions/${t.id}`, { note: next ?? '' })
    return [
      'Note modifiée :',
      ...lines,
      '',
      `Pour annuler : set_transaction_note id "${t.id}", note ${JSON.stringify(current ?? '')}, confirm: true.`,
    ].join('\n')
  },
})
