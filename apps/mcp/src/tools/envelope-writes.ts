/**
 * Envelopes from Claude (#518): create the envelope a project budget ends
 * with, add to one from « libre », and let one pay an expense or carry a
 * transfer out (#537). An envelope is never a transaction
 * (ADR 0008): balances, statistics and net worth stay as they are. Changing,
 * deleting or taking money out of an envelope stays in the app.
 */
import { z } from 'zod'
import type {
  AccountDto,
  AccountEnvelopesDto,
  CreateEnvelopeDto,
  EnvelopeDetailDto,
  EnvelopeSummaryDto,
  SetEstimateDto,
  TransactionDto,
} from '../api/types.js'
import type { ApiClient } from '../api/client.js'
import { euros, frenchDate, ofMonth, parseEuros } from '../format.js'
import {
  DATE_PATTERN,
  listAccounts,
  normalize,
  pickAccount,
  UUID_PATTERN,
} from './lookup.js'
import { envelopeLine, estimateText } from './savings.js'
import { defineTool, ToolInputError } from './tool.js'
import {
  confirmSchema,
  loadTransactions,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionRef,
} from './write.js'

/** Accounts an envelope starts on in one call. */
const MAX_START = 5
/** The API's ceiling for one amount: 10 000 000 €. */
const AMOUNT_MAX_CENTS = 1_000_000_000

const IN_APP =
  "Pour la modifier, la supprimer ou en reprendre de l'argent : dans l'application, Épargne › Enveloppes."
const NOTHING = "Rien n'a été modifié."

const amountSchema = z
  .string()
  .max(20)
  .describe('Euros, e.g. "300" or "42,50".')

/** Positive cents from euros typed as text. */
function cents(text: string, what: string): number {
  const parsed = parseEuros(text)
  if (
    !parsed ||
    parsed.sign !== null ||
    parsed.cents < 1 ||
    parsed.cents > AMOUNT_MAX_CENTS
  ) {
    throw new ToolInputError(
      `${what} « ${text} » invalide : un montant en euros sans signe, par exemple 300 ou 42,50. ${NOTHING}`,
    )
  }
  return parsed.cents
}

/** The envelopes still in use with this name (accents and case ignored). */
async function sameName(
  api: ApiClient,
  name: string,
): Promise<EnvelopeSummaryDto[]> {
  const list = await api.get<EnvelopeSummaryDto[]>('/api/envelopes')
  return list.filter((e) => normalize(e.name) === normalize(name))
}

function split(api: ApiClient, account: AccountDto) {
  return api.get<AccountEnvelopesDto>(`/api/accounts/${account.id}/envelopes`)
}

/** « Libre » before → after on the account, or why it cannot be taken. */
function freeLine(
  account: AccountDto,
  current: AccountEnvelopesDto,
  amount: number,
): string {
  const free = current.freeCents ?? 0
  if (amount > free) {
    throw new ToolInputError(
      `${account.name} n'a que ${euros(Math.max(0, free))} « libre » (solde ${euros(current.balanceCents ?? 0)}, dont ${euros(current.allocatedCents)} déjà dans des enveloppes) : impossible d'y mettre ${euros(amount)} de côté. ${NOTHING}`,
    )
  }
  return `- ${account.name} : ${euros(amount)} mis de côté · « libre » ${euros(free)} → ${euros(free - amount)} (solde inchangé : ${euros(current.balanceCents ?? 0)})`
}

/** Lines of an estimate in one call (the API's ceiling). */
const MAX_ESTIMATE_LINES = 30

const estimateSchema = z
  .object({
    lines: z
      .array(
        z.object({ label: z.string().max(60), amount: z.string().max(20) }),
      )
      .max(MAX_ESTIMATE_LINES),
    margin: z.string().max(6).optional().describe('Percent.'),
  })
  .optional()
  .describe('Cost lines; target = sum + margin. Existing name: replaces.')

/** The API body of an estimate typed by Claude, or why it is refused. */
function estimateBody(input: {
  lines: { label: string; amount: string }[]
  margin?: string
}): SetEstimateDto {
  const lines = input.lines.map((l) => {
    const label = l.label.trim()
    if (label === '') throw new ToolInputError(`Ligne sans nom. ${NOTHING}`)
    return { label, amountCents: cents(l.amount, `Ligne « ${label} »`) }
  })
  let marginBp: number | null = null
  if (input.margin !== undefined && input.margin.trim() !== '') {
    const percent = Number(
      input.margin.trim().replace(/,/g, '.').replace(/%/g, ''),
    )
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) {
      throw new ToolInputError(
        `Marge « ${input.margin} » invalide : un pourcentage entre 0 et 100, par exemple 10. ${NOTHING}`,
      )
    }
    marginBp = Math.round(percent * 100)
  }
  return { lines, marginBp: lines.length > 0 ? marginBp : null }
}

/** What an estimate gives, as the API will count it. */
function estimatePreview(body: SetEstimateDto): string {
  if (body.lines.length === 0) {
    return 'Sans estimation : l’objectif reste tel quel, à changer dans l’application.'
  }
  const sum = body.lines.reduce((s, l) => s + l.amountCents, 0)
  const marginCents = Math.round((sum * (body.marginBp ?? 0)) / 10_000)
  return `Estimation : ${estimateText({
    lines: body.lines.map((l, i) => ({
      id: String(i),
      label: l.label,
      icon: null,
      amountCents: l.amountCents,
    })),
    marginBp: body.marginBp ?? null,
    marginCents,
    totalCents: sum + marginCents,
  })} = objectif`
}

export const createEnvelopeTool = defineTool({
  name: 'create_envelope',
  title: 'Créer une enveloppe',
  description:
    'Create an envelope (money set aside, never a transaction): optional target or estimate, due date, start from accounts’ « libre ». Existing name: only estimate changes it.',
  write: { idempotent: true },
  inputSchema: {
    name: z.string().min(1).max(100),
    target: amountSchema.optional().describe('Target, euros.'),
    dueDate: z.string().regex(DATE_PATTERN).optional().describe('YYYY-MM-DD.'),
    start: z
      .array(z.object({ account: z.string().max(100), amount: amountSchema }))
      .max(MAX_START)
      .optional()
      .describe('From each account’s « libre ».'),
    estimate: estimateSchema,
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    const name = args.name.trim()
    if (name === '') throw new ToolInputError(`Nom vide. ${NOTHING}`)
    const targetCents =
      args.target === undefined ? undefined : cents(args.target, 'Objectif')
    const estimate =
      args.estimate === undefined ? undefined : estimateBody(args.estimate)
    if (estimate && estimate.lines.length > 0 && targetCents !== undefined) {
      throw new ToolInputError(
        `Avec une estimation, l'objectif est la somme des lignes et de la marge : retirez target. ${NOTHING}`,
      )
    }
    const accounts =
      (args.start ?? []).length > 0 ? await listAccounts(api) : []
    const start = (args.start ?? []).map((s) => ({
      account: pickAccount(accounts, s.account),
      amountCents: cents(s.amount, 'Montant'),
    }))
    if (new Set(start.map((s) => s.account.id)).size !== start.length) {
      throw new ToolInputError(`Un seul montant par compte. ${NOTHING}`)
    }

    const existing = await sameName(api, name)
    if (existing.length === 1 && estimate !== undefined) {
      return setEstimate(api, existing[0]!, estimate, args.confirm)
    }
    if (existing.length > 0) {
      return [
        `Une enveloppe « ${name} » existe déjà, rien n'a été créé :`,
        ...existing.map(envelopeLine),
        'Pour y ajouter de l’argent : add_to_envelope.',
      ].join('\n')
    }
    const lines = await Promise.all(
      start.map(async (s) =>
        freeLine(s.account, await split(api, s.account), s.amountCents),
      ),
    )
    const what = [
      `Enveloppe « ${name} »`,
      targetCents === undefined
        ? 'sans montant visé'
        : `objectif ${euros(targetCents)}`,
      ...(args.dueDate ? [`pour le ${frenchDate(args.dueDate)}`] : []),
    ].join(' · ')

    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        estimate && estimate.lines.length > 0
          ? `Enveloppe « ${name} »${args.dueDate ? ` · pour le ${frenchDate(args.dueDate)}` : ''}\n${estimatePreview(estimate)}`
          : what,
        lines.length > 0 ? 'Pour commencer :' : 'Vide pour l’instant.',
        ...lines,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    const body: CreateEnvelopeDto = {
      name,
      ...(targetCents === undefined ? {} : { targetCents }),
      ...(args.dueDate ? { dueDate: args.dueDate } : {}),
      ...(estimate && estimate.lines.length > 0 ? { estimate } : {}),
      start: start.map((s) => ({
        accountId: s.account.id,
        amountCents: s.amountCents,
      })),
    }
    const created = await api.send<EnvelopeSummaryDto>(
      'POST',
      '/api/envelopes',
      body,
    )
    return [
      'Enveloppe créée (aucun solde ni statistique ne change) :',
      envelopeLine(created),
      IN_APP,
    ].join('\n')
  },
})

/**
 * Replaces an existing envelope's estimate (#940): a plan, never money, so
 * no balance or « libre » changes.
 */
async function setEstimate(
  api: ApiClient,
  envelope: EnvelopeSummaryDto,
  body: SetEstimateDto,
  confirm: boolean | undefined,
): Promise<string> {
  const before = envelope.estimate
    ? `Avant : ${estimateText(envelope.estimate)}`
    : `Avant : objectif ${envelope.targetCents === null ? 'aucun' : euros(envelope.targetCents)}, sans estimation`
  if (confirm !== true) {
    return [
      PREVIEW_HEADER,
      `Enveloppe « ${envelope.name} » (${euros(envelope.totalCents)} de côté)`,
      before,
      `Après : ${estimatePreview(body)}`,
      'Aucun solde ni « libre » ne change.',
      '',
      PREVIEW_FOOTER,
    ].join('\n')
  }
  const after = await api.send<EnvelopeDetailDto>(
    'PUT',
    `/api/envelopes/${envelope.id}/estimate`,
    body,
  )
  return [
    'Estimation enregistrée (aucun solde ni statistique ne change) :',
    envelopeLine(after),
    IN_APP,
  ].join('\n')
}

/** The envelope in use named so (exact, else the only one containing it). */
function pickEnvelope(
  envelopes: EnvelopeSummaryDto[],
  input: string,
): EnvelopeSummaryDto {
  const wanted = normalize(input)
  const exact = envelopes.filter((e) => normalize(e.name) === wanted)
  const matches =
    exact.length > 0
      ? exact
      : envelopes.filter((e) => normalize(e.name).includes(wanted))
  const envelope = matches.length === 1 ? matches[0] : undefined
  if (!envelope) {
    throw new ToolInputError(
      `L'enveloppe « ${input} » ${matches.length > 1 ? 'est ambiguë' : 'est introuvable'}. Enveloppes : ${envelopes.map((e) => e.name).join(', ') || 'aucune (create_envelope)'}. ${NOTHING}`,
    )
  }
  return envelope
}

function heldBy(current: AccountEnvelopesDto, envelopeId: string): number {
  return (
    current.envelopes.find((e) => e.envelopeId === envelopeId)?.amountCents ?? 0
  )
}

/** The owner's part of an expense: minus what others owe him (#359). */
function ownPart(t: TransactionDto): number {
  const owed = t.shares
    .filter((s) => s.direction === 'owed_to_me')
    .reduce((sum, s) => sum + Math.abs(s.amountCents), 0)
  return Math.abs(t.amountCents) - owed
}

/** Where what the envelope pays goes in the month's budget (ADR 0008 §5). */
function budgetLine(t: TransactionDto, amount: number): string {
  const names =
    t.splits.length > 0
      ? [...new Set(t.splits.map((s) => s.category.name))]
      : [t.category?.name ?? 'sans catégorie']
  return `- Budget ${ofMonth(t.bookingDate.slice(0, 7))} : ${euros(amount)} payés par l'enveloppe s'ajoutent à ${names.join(', ')} (la dépense garde sa catégorie et compte une fois).`
}

/**
 * Let an envelope pay an expense or carry a transfer out (#537): the
 * envelope's money on the account goes down, « libre » up, and no balance,
 * statistic or net worth changes. Attaching twice changes nothing more;
 * detaching stays in the app.
 */
async function attach(
  api: ApiClient,
  envelope: EnvelopeSummaryDto,
  transactionId: string,
  amountText: string | undefined,
  confirm: boolean | undefined,
): Promise<string> {
  const [t] = await loadTransactions(api, [transactionId])
  if (!t) throw new ToolInputError(`Opération introuvable. ${NOTHING}`)
  if (t.envelopeId !== null) {
    if (t.envelopeId === envelope.id) {
      return `« ${envelope.name} » paie déjà ${euros(Math.abs(t.envelopeAmountCents ?? 0))} de ${transactionRef(t)} : rien n'a changé.`
    }
    throw new ToolInputError(
      `${transactionRef(t)} est déjà rangée dans une autre enveloppe : à détacher dans l'application. ${NOTHING}`,
    )
  }
  const expense = t.kind === 'expense' && t.amountCents < 0
  const transfer = t.kind === 'transfer' && t.amountCents < 0
  if (t.accountId === null || (!expense && !transfer)) {
    throw new ToolInputError(
      `Une enveloppe ne paie qu'une dépense ou un virement sortant d'un de vos comptes ; ${transactionRef(t)} n'en est pas un (un remboursement se range dans l'application). ${NOTHING}`,
    )
  }
  if (transfer && t.counterpartAccountId === null) {
    throw new ToolInputError(
      `Liez d'abord ce virement à son autre compte (categorize_transactions, counterpart). ${NOTHING}`,
    )
  }
  const limit = expense ? ownPart(t) : -t.amountCents
  if (limit <= 0) {
    throw new ToolInputError(
      `Rien de cette dépense n'est à votre charge (d'autres vous la doivent). ${NOTHING}`,
    )
  }
  const current = await api.get<AccountEnvelopesDto>(
    `/api/accounts/${t.accountId}/envelopes`,
  )
  const held = heldBy(current, envelope.id)
  const account = t.accountName ?? 'ce compte'
  const amount =
    amountText === undefined
      ? Math.min(limit, held)
      : cents(amountText, 'Montant')
  if (amount > limit) {
    throw new ToolInputError(
      `${euros(amount)} : plus que ${expense ? 'votre part de la dépense' : 'le virement'} (${euros(limit)}). ${NOTHING}`,
    )
  }
  if (amount <= 0 || amount > held) {
    throw new ToolInputError(
      `« ${envelope.name} » n'a que ${euros(held)} sur ${account} : impossible d'en payer ${euros(amount > 0 ? amount : limit)}. Ajoutez-y d'abord de l'argent (add_to_envelope sans transaction). ${NOTHING}`,
    )
  }
  const free = current.freeCents ?? 0
  const lines = [
    `« ${envelope.name} » ${expense ? 'paie' : 'suit'} ${euros(amount)} de ${transactionRef(t)}`,
    `- ${account} : « ${envelope.name} » ${euros(held)} → ${euros(held - amount)} · « libre » ${euros(free)} → ${euros(free + amount)} (solde inchangé)`,
  ]
  if (expense) lines.push(budgetLine(t, amount))
  else {
    const other = await api.get<AccountEnvelopesDto>(
      `/api/accounts/${t.counterpartAccountId}/envelopes`,
    )
    const there = heldBy(other, envelope.id)
    const otherFree = other.freeCents ?? 0
    lines.push(
      `- ${t.counterpartAccountName ?? 'Autre compte'} : « ${envelope.name} » ${euros(there)} → ${euros(there + amount)} · « libre » ${euros(otherFree)} → ${euros(otherFree - amount)} (solde inchangé)`,
    )
  }
  lines.push('Aucun solde, statistique ni patrimoine ne change.')

  if (confirm !== true) {
    return [PREVIEW_HEADER, ...lines, '', PREVIEW_FOOTER].join('\n')
  }
  const after = await api.send<EnvelopeDetailDto>(
    'POST',
    `/api/envelopes/${envelope.id}/transactions`,
    { transactionId: t.id, amountCents: amount },
  )
  return [
    `Fait : « ${envelope.name} » ${expense ? 'a payé' : 'suit'} ${euros(amount)} de ${transactionRef(t)} ; il y reste ${euros(after.totalCents)} en tout.`,
    ...lines.slice(1),
    "Pour la détacher : dans l'application, sur l'opération.",
  ].join('\n')
}

export const addToEnvelopeTool = defineTool({
  name: 'add_to_envelope',
  title: 'Ajouter à une enveloppe',
  description:
    'Add money to an envelope from an account’s « libre » (balance unchanged; each call adds), or with transaction let it pay that expense or transfer out (once).',
  write: { idempotent: false },
  inputSchema: {
    envelope: z.string().max(100),
    account: z.string().max(100).optional().describe('Not with transaction.'),
    amount: amountSchema
      .optional()
      .describe('With transaction: default all it can.'),
    transaction: z
      .string()
      .regex(UUID_PATTERN)
      .optional()
      .describe(
        'Expense or transfer out id (« À ranger », search_transactions).',
      ),
    confirm: confirmSchema,
  },
  async run({ api }, args) {
    if (args.envelope.trim() === '') {
      throw new ToolInputError(`Indiquez l'enveloppe. ${NOTHING}`)
    }
    if (args.transaction !== undefined) {
      if (args.account !== undefined) {
        throw new ToolInputError(
          `Avec transaction, le compte est celui de l'opération : retirez account. ${NOTHING}`,
        )
      }
      const envelopes = await api.get<EnvelopeSummaryDto[]>('/api/envelopes')
      return attach(
        api,
        pickEnvelope(envelopes, args.envelope),
        args.transaction,
        args.amount,
        args.confirm,
      )
    }
    if (args.account === undefined || args.account.trim() === '') {
      throw new ToolInputError(`Indiquez le compte. ${NOTHING}`)
    }
    if (args.amount === undefined) {
      throw new ToolInputError(`Indiquez le montant. ${NOTHING}`)
    }
    const amountCents = cents(args.amount, 'Montant')
    const [envelopes, accounts] = await Promise.all([
      api.get<EnvelopeSummaryDto[]>('/api/envelopes'),
      listAccounts(api),
    ])
    const envelope = pickEnvelope(envelopes, args.envelope)
    const account = pickAccount(accounts, args.account)
    const current = await split(api, account)
    const line = freeLine(account, current, amountCents)
    const held = heldBy(current, envelope.id)

    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        `« ${envelope.name} » sur ${account.name} : ${euros(held)} → ${euros(held + amountCents)}`,
        line,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }

    const after = await api.send<AccountEnvelopesDto>(
      'POST',
      `/api/envelopes/${envelope.id}/top-up`,
      { accountId: account.id, amountCents },
    )
    const holds =
      after.envelopes.find((e) => e.envelopeId === envelope.id)?.amountCents ??
      held + amountCents
    return [
      `${euros(amountCents)} ajoutés à « ${envelope.name} » sur ${account.name} : ${euros(holds)} y sont mis de côté, « libre » ${euros(after.freeCents ?? 0)} (solde inchangé).`,
      IN_APP,
    ].join('\n')
  },
})
