/**
 * `add_payslip` (#794, epic #788): a payslip Claude read (a PDF the owner
 * dropped in the conversation, which no reader of Capi knows) added through
 * the same preview as the app's « Ajouter une fiche » (#791). Without
 * `confirm` it only calls `POST /api/payslips/preview` (read-only for a
 * token): the same month already there, what does not add up, the salary
 * bank row it would be linked to. With `confirm: true` it previews again and
 * creates it once (`POST /api/payslips`); a payslip already there is never
 * replaced, changing or deleting one stays in the app. Payslips are
 * information only, never income: the salary counts through its bank row.
 */
import { z } from 'zod'
import { ApiError } from '../api/client.js'
import type {
  PayslipBankRowDto,
  PayslipDto,
  PayslipInputDto,
  PayslipPreviewDto,
} from '../api/types.js'
import {
  euros,
  frenchDate,
  frenchMonth,
  parseEuros,
  signedEuros,
  THIRD_PARTY_NOTE,
  thirdParty,
} from '../format.js'
import { DATE_PATTERN, MONTH_PATTERN } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'
import { confirmSchema, PREVIEW_FOOTER, PREVIEW_HEADER } from './write.js'

/** Same limits as the API (`PAYSLIP_EMPLOYER_MAX`, `PAYSLIP_AMOUNT_MAX_CENTS`). */
export const PAYSLIP_EMPLOYER_MAX = 80
const PAYSLIP_AMOUNT_MAX_CENTS = 100_000_000

const amount = (printed: string) => z.string().describe(`« ${printed} », €`)

function cents(field: string, text: string, minimum: number): number {
  const parsed = text.length > 30 ? null : parseEuros(text)
  if (
    !parsed ||
    parsed.sign === '-' ||
    parsed.cents < minimum ||
    parsed.cents > PAYSLIP_AMOUNT_MAX_CENTS
  ) {
    throw new ToolInputError(
      `${field} « ${text} » invalide : un montant en euros positif, au plus deux décimales (ex. 2 345,67), jusqu'à 1 000 000 €.`,
    )
  }
  return parsed.cents
}

function bankRow(row: PayslipBankRowDto): string {
  return `${frenchDate(row.bookingDate)} · ${signedEuros(row.amountCents)} · ${thirdParty(row.label)}`
}

const WARNINGS: Record<PayslipPreviewDto['warnings'][number], string> = {
  net_does_not_add_up:
    'Le net avant impôt moins l’impôt ne donne pas le net payé : une retenue (titres-restaurant, acompte, mutuelle…) l’explique peut-être ; relisez la fiche.',
  same_month:
    'Une fiche d’un autre employeur existe déjà pour ce mois (deux employeurs ce mois-là ?).',
  lines_do_not_add_up:
    'Les lignes de la fiche ne retombent pas du brut sur le net avant impôt ; relisez-les.',
}

function describe(input: PayslipInputDto): string[] {
  return [
    `Fiche de paie de ${frenchMonth(input.payMonth)} · employeur ${thirdParty(input.employer)}`,
    `- Salaire brut : ${euros(input.grossCents)}`,
    `- Net avant impôt : ${euros(input.netBeforeTaxCents)}`,
    `- Impôt prélevé à la source : ${euros(input.incomeTaxCents)}`,
    `- Net payé : ${euros(input.netPaidCents)}, versé le ${frenchDate(input.paidOn)}`,
    `- Net imposable : ${euros(input.netTaxableCents)}`,
  ]
}

export const addPayslipTool = defineTool({
  name: 'add_payslip',
  title: 'Ajouter une fiche de paie',
  description:
    'Add a payslip read from its PDF (method: Capi skill, « document »), linked to its salary bank row. Never income, never replaces one.',
  write: { idempotent: true },
  inputSchema: {
    month: z.string().regex(MONTH_PATTERN).describe('Pay month'),
    employer: z.string().min(1).max(PAYSLIP_EMPLOYER_MAX),
    gross: amount('Salaire brut'),
    netBeforeTax: amount('Net à payer avant impôt'),
    incomeTax: amount('Impôt prélevé à la source'),
    netPaid: amount('Net payé'),
    netTaxable: amount('Net imposable'),
    paidOn: z.string().regex(DATE_PATTERN).describe('Payment day'),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const employer = args.employer.trim().replace(/\s+/g, ' ')
    if (!employer) throw new ToolInputError('Précisez l’employeur.')
    const input: PayslipInputDto = {
      payMonth: args.month,
      employer,
      grossCents: cents('Salaire brut', args.gross, 1),
      netBeforeTaxCents: cents('Net avant impôt', args.netBeforeTax, 0),
      incomeTaxCents: cents('Impôt', args.incomeTax, 0),
      netPaidCents: cents('Net payé', args.netPaid, 0),
      netTaxableCents: cents('Net imposable', args.netTaxable, 0),
      paidOn: args.paidOn,
    }
    if (input.netPaidCents > input.grossCents) {
      throw new ToolInputError(
        'Le net payé dépasse le brut : relisez la fiche. Rien n’a été ajouté.',
      )
    }

    const preview = await api.send<PayslipPreviewDto>(
      'POST',
      '/api/payslips/preview',
      input,
    )
    const lines = describe(input)
    if (preview.existingId) {
      return [
        `Rien n’a été ajouté : une fiche de ${frenchMonth(input.payMonth)} de cet employeur existe déjà dans Capi (id ${preview.existingId}). Pour la corriger, le propriétaire l’ouvre dans Capi › Salaire.`,
        ...lines,
        THIRD_PARTY_NOTE,
      ].join('\n')
    }
    // Money in of exactly the net paid within 5 days: shown in the preview,
    // linked on confirm, unlinked in the app if it is not the salary.
    const proposed = preview.proposedTransaction
    const linkLine = proposed
      ? `Reliée à l’opération du salaire : ${bankRow(proposed)} (à délier dans Capi si ce n’est pas elle).`
      : 'Aucune opération du net payé à ±5 jours sur les comptes : la fiche reste non reliée (elle le sera dans Capi quand le relevé sera importé).'
    const warnings = preview.warnings.map((w) => `Attention : ${WARNINGS[w]}`)

    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        ...lines,
        linkLine,
        ...warnings,
        'Une fiche de paie est une information : elle ne compte jamais comme revenu (le salaire compte par son opération bancaire).',
        PREVIEW_FOOTER,
        THIRD_PARTY_NOTE,
      ].join('\n')
    }

    let created: PayslipDto
    try {
      created = await api.send<PayslipDto>('POST', '/api/payslips', {
        ...input,
        transactionId: proposed?.id ?? null,
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        return `Rien n’a été ajouté : une fiche de ${frenchMonth(input.payMonth)} de cet employeur existe déjà dans Capi.`
      }
      throw error
    }
    return [
      `Fiche de paie ajoutée (id ${created.id}).`,
      ...describe(created),
      created.transaction
        ? `Reliée à : ${bankRow(created.transaction)}.`
        : 'Non reliée à une opération bancaire.',
      ...warnings,
      'Pour garder le PDF dans le coffre-fort, appelez file_document (kind "payslip", même mois). Modifier ou supprimer la fiche : dans Capi › Salaire.',
      THIRD_PARTY_NOTE,
    ].join('\n')
  },
})
