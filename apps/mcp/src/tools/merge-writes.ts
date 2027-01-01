/**
 * `merge_expected` (#1904): an expected charge (« Prévu ») an import left
 * beside its bank row is merged into it. Without the bank row's id, lists
 * the rows it may be; the owner decides, never the tool.
 */
import { z } from 'zod'
import type {
  MergeCandidateDto,
  MergeCandidatesDto,
  MergeConflictField,
  MergeField,
  MergeOperationDto,
  MergePreviewDto,
  MergeValueDto,
  TransactionDto,
} from '../api/types.js'
import { euros, frenchDate, signedEuros, thirdParty } from '../format.js'
import { UUID_PATTERN } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'
import {
  confirmSchema,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionRef,
} from './write.js'

const FIELD_LABELS: Record<MergeField, string> = {
  category: 'Catégorie',
  note: 'Note',
  shares: 'Partage',
  subscription: 'Abonnement',
  envelope: 'Enveloppe',
  receipt: 'Justificatif',
  one_off: 'Exceptionnelle',
}

const CONFLICT_FIELDS = [
  'category',
  'note',
  'shares',
  'envelope',
  'receipt',
] as const satisfies readonly MergeConflictField[]

const BLOCKED: Record<NonNullable<MergePreviewDto['blockedBy']>, string> = {
  month_closed:
    "Le mois est clôturé : il se rouvre dans l'application (« Bilan du mois › Rouvrir »).",
  both_settled:
    "Les deux opérations ont un partage déjà remboursé : à régler d'abord dans l'application.",
}

/** One of the two operations, with its id. */
export function mergeOperation(o: MergeOperationDto): string {
  return `${frenchDate(o.bookingDate)} · ${signedEuros(o.amountCents)} · ${thirdParty(o.name)} · id ${o.id}`
}

/** A bank row proposed, and whether its label names the merchant. */
export function mergeCandidate(c: MergeCandidateDto): string {
  return `${mergeOperation(c)}${c.sameMerchant ? '' : ' (autre nom, même montant)'}`
}

function valueText(value: MergeValueDto): string {
  const parts = [
    value.text === null ? 'oui' : thirdParty(value.text),
    ...(value.amountCents === null ? [] : [euros(value.amountCents)]),
    ...(value.direction === null
      ? []
      : [value.direction === 'owed_to_me' ? 'à recevoir' : 'à rendre']),
    ...(value.repaidCents ? [`déjà réglé ${euros(value.repaidCents)}`] : []),
  ]
  return parts.join(' ')
}

const valuesText = (values: MergeValueDto[]) => values.map(valueText).join(', ')

function previewLines(
  preview: MergePreviewDto,
  keepBank: ReadonlySet<MergeConflictField>,
): string[] {
  return [
    `« Prévu » qui disparaît : ${mergeOperation(preview.expected)}`,
    `Opération gardée, montant, jour et libellé inchangés : ${mergeCandidate(preview.kept)}`,
    ...(preview.takes.length > 0 ? ['Elle reprend :'] : []),
    ...preview.takes.map(
      (take) => `- ${FIELD_LABELS[take.field]} : ${valuesText(take.values)}`,
    ),
    ...(preview.conflicts.length > 0
      ? ['Valeurs différentes, à faire choisir au propriétaire :']
      : []),
    ...preview.conflicts.map((conflict) => {
      const bank = keepBank.has(conflict.field)
      return `- ${FIELD_LABELS[conflict.field]} (${conflict.field}) : « Prévu » ${valuesText(conflict.expected)}${bank ? '' : ' [gardé]'} ; banque ${valuesText(conflict.bank)}${bank ? ' [gardé]' : ''}`
    }),
  ]
}

export const mergeExpectedTool = defineTool({
  name: 'merge_expected',
  title: 'Fusionner un « Prévu »',
  description:
    'Merge a « Prévu » left beside its bank row into it. Without bankId: lists the rows it may be.',
  write: { idempotent: true },
  inputSchema: {
    id: z
      .string()
      .regex(UUID_PATTERN)
      .describe('The « Prévu » (integrity_checks).'),
    bankId: z.string().regex(UUID_PATTERN).optional(),
    keepBank: z
      .array(z.enum(CONFLICT_FIELDS))
      .optional()
      .describe(
        'Differing values kept from the bank; others from the « Prévu ».',
      ),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const path = `/api/transactions/${args.id}/merge`
    const { expected, candidates } = await api.get<MergeCandidatesDto>(path)
    if (candidates.length === 0) {
      return `Aucune opération de la banque du même compte et du même montant à 5 jours près pour : ${mergeOperation(expected)}.`
    }
    if (args.bankId === undefined) {
      return [
        `« Prévu » : ${mergeOperation(expected)}`,
        'Opérations de la banque possibles, la plus probable en premier :',
        ...candidates.map((c) => `- ${mergeCandidate(c)}`),
        "Rien n'est modifié : demandez au propriétaire laquelle est la bonne, puis relancez avec bankId.",
      ].join('\n')
    }
    if (!candidates.some((c) => c.id === args.bankId)) {
      throw new ToolInputError(
        "Cette opération n'est pas une de celles proposées : relancez sans bankId pour les voir.",
      )
    }
    const preview = await api.get<MergePreviewDto>(`${path}/${args.bankId}`)
    if (preview.blockedBy) throw new ToolInputError(BLOCKED[preview.blockedBy])
    const keepBank = new Set(args.keepBank ?? [])
    const lines = previewLines(preview, keepBank)
    if (args.confirm !== true) {
      return [PREVIEW_HEADER, ...lines, '', PREVIEW_FOOTER].join('\n')
    }
    const kept = await api.send<TransactionDto>('POST', path, {
      transactionId: args.bankId,
      choices: preview.conflicts.map(({ field }) => ({
        field,
        keep: keepBank.has(field) ? 'bank' : 'expected',
      })),
    })
    return [
      'Fusion faite, la dépense ne compte plus qu’une fois :',
      `- ${transactionRef(kept)}`,
      ...lines.slice(2),
    ].join('\n')
  },
})
