/**
 * `paid_for_me` (#1025): « Quelqu’un a payé pour moi » from Claude. A contact
 * paid a bill; the owner's part becomes a manual expense without an account
 * and what he owes them an `i_owe` item (`POST /api/receivables/debts`), or
 * the same every month (`POST /api/contact-charges`, « Chaque mois », #1027).
 * Preview first, `confirm: true` with the preview's id to write; a re-run
 * finds the debt already noted and writes nothing more. Changing, deleting
 * and stopping a monthly charge stay in the app.
 */
import { z } from 'zod'
import type { ApiClient } from '../api/client.js'
import type {
  CategoryDto,
  ContactChargeDto,
  ContactDto,
  ContactOwedDto,
  CreateDebtDto,
  TransactionDto,
} from '../api/types.js'
import {
  euros,
  frenchDate,
  parisToday,
  parseEuros,
  thirdParty,
} from '../format.js'
import {
  DATE_PATTERN,
  listCategories,
  normalize,
  pickCategory,
} from './lookup.js'
import { pickContact } from './owed.js'
import { divideHalfEven } from './owed-writes.js'
import { defineTool, ToolInputError } from './tool.js'
import {
  confirmSchema,
  PREVIEW_FOOTER,
  PREVIEW_HEADER,
  transactionRef,
} from './write.js'

const MAX_EQUAL_PARTS = 20

/**
 * The owner's part of `billCents`: « moitié », « 1/n » (equal parts between
 * n people, him included), a percentage (« 30 % », « 12,5 % ») or euros.
 * Integer cents only, half to even (`owed/shares.ts`).
 */
export function myPartOf(text: string, billCents: number): number {
  const key = normalize(text).replace(/\s+/g, '')
  if (key === 'moitie' || key === 'half') return divideHalfEven(billCents, 2)
  const equal = /^1\/(\d{1,2})$/.exec(key)
  if (equal) {
    const people = Number(equal[1])
    if (people < 2 || people > MAX_EQUAL_PARTS) {
      throw new ToolInputError(
        `Parts égales entre 2 et ${MAX_EQUAL_PARTS} personnes (ex. « 1/3 »).`,
      )
    }
    return divideHalfEven(billCents, people)
  }
  const rate = /^(\d{1,3})(?:[.,](\d{1,2}))?%$/.exec(key)
  if (rate) {
    const hundredths =
      Number(rate[1]) * 100 + Number((rate[2] ?? '').padEnd(2, '0'))
    if (hundredths < 1 || hundredths > 10000) {
      throw new ToolInputError(`« ${text} » : un pourcentage entre 0 et 100.`)
    }
    return divideHalfEven(billCents * hundredths, 10000)
  }
  const parsed = parseEuros(text)
  if (!parsed || parsed.sign === '-') {
    throw new ToolInputError(
      `Part « ${text} » invalide : des euros (« 24 »), « 30 % », « moitié » ou « 1/3 ».`,
    )
  }
  return parsed.cents
}

function positiveEuros(text: string, what: string): number {
  const parsed = parseEuros(text)
  if (!parsed || parsed.cents < 1 || parsed.sign === '-') {
    throw new ToolInputError(
      `${what} « ${text} » invalide : des euros sans signe (ex. 80 ou 12,50).`,
    )
  }
  return parsed.cents
}

/** Already noted: the same debt that day, or the same monthly charge. */
function alreadyNoted(
  owed: ContactOwedDto,
  debt: { date: string; label: string; billCents: number; partCents: number },
  monthly: boolean,
): boolean {
  if (monthly) {
    return owed.sharedItems.some(
      (s) =>
        s.contactChargeId !== null &&
        s.monthlyCents === debt.partCents &&
        s.dayOfMonth === Number(debt.date.slice(8)) &&
        normalize(s.name) === normalize(debt.label),
    )
  }
  return [...owed.iOwe.open, ...owed.iOwe.history].some(
    (r) =>
      r.bookingDate === debt.date &&
      r.amountCents === debt.partCents &&
      r.billCents === debt.billCents &&
      normalize(r.label) === normalize(debt.label),
  )
}

/** The debt as the owner gave it, checked before any request. */
interface Debt {
  billCents: number
  partCents: number
  date: string
  monthly: boolean
  /** A monthly charge starting after today: nothing owed before (#1036). */
  ahead: boolean
}

function readDebt(
  args: { bill: string; part: string; date?: string; monthly?: boolean },
  today: string,
): Debt {
  const billCents = positiveEuros(args.bill, 'Facture')
  const partCents = myPartOf(args.part, billCents)
  if (partCents < 1 || partCents > billCents) {
    throw new ToolInputError(
      `Ma part (${euros(partCents)}) doit être entre 0,01 € et la facture (${euros(billCents)}). Rien n’a été modifié.`,
    )
  }
  const date = args.date ?? today
  const monthly = args.monthly === true
  // A monthly charge may start ahead, up to a year (#1036); a one-off never.
  if (date > (monthly ? oneYearAfter(today) : today)) {
    throw new ToolInputError(
      monthly
        ? `Le ${frenchDate(date)} est à plus d’un an : choisissez un premier mois plus proche.`
        : `Le ${frenchDate(date)} est dans le futur : notez la dépense le jour où elle a été payée.`,
    )
  }
  return { billCents, partCents, date, monthly, ahead: date > today }
}

/** The same day a year later (YYYY-MM-DD, compared as text). */
function oneYearAfter(day: string): string {
  return `${Number(day.slice(0, 4)) + 1}${day.slice(4)}`
}

function expenseCategory(categories: CategoryDto[], input: string) {
  const category = pickCategory(categories, input)
  if (!category || category.kind !== 'expense') {
    throw new ToolInputError(
      `« ${input} » n’est pas une catégorie de dépense (list_categories).`,
    )
  }
  return category
}

interface Plan extends Debt {
  known: ContactDto | null
  name: string
  label: string
  category: CategoryDto
}

function nothingToDo(plan: Plan): string {
  const { name, label, partCents, date } = plan
  return plan.monthly
    ? `Rien à modifier : ${thirdParty(label)} (${euros(partCents)}) est déjà suivi chaque mois avec ${thirdParty(name)}.`
    : `Rien à modifier : ${euros(partCents)} dus à ${thirdParty(name)} pour ${thirdParty(label)} le ${frenchDate(date)} sont déjà notés. Si c’en est une autre, notez-la dans l’application.`
}

function previewText(plan: Plan): string {
  const { known, name, label, category, billCents, partCents, date } = plan
  const iOweBefore = known?.iOweCents ?? 0
  return [
    PREVIEW_HEADER,
    `Payé par : ${thirdParty(name)}${known ? '' : ' (nouveau contact)'}`,
    `Facture : ${euros(billCents)} · ${frenchDate(date)} · ${thirdParty(label)}`,
    `Ma part : ${euros(partCents)} en ${category.name} (ma dépense, sans compte)`,
    plan.monthly
      ? `Chaque mois : la même chose le ${Number(date.slice(8))}, jusqu’à « Arrêter » dans l’application.`
      : null,
    plan.ahead
      ? `Je dois à ${thirdParty(name)} : rien avant le ${frenchDate(date)}, puis ${euros(partCents)} par mois`
      : `Je dois à ${thirdParty(name)} : ${euros(iOweBefore)} → ${euros(iOweBefore + partCents)}`,
    known && known.owedToMeCents > 0
      ? `${thirdParty(name)} me doit aussi ${euros(known.owedToMeCents)} : l’application proposera de compenser.`
      : null,
    '',
    PREVIEW_FOOTER,
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}

async function save(
  api: ApiClient,
  plan: Plan,
  label: string | undefined,
): Promise<string> {
  const { known, name, partCents } = plan
  const body: CreateDebtDto = {
    ...(known ? { contactId: known.id } : { contactName: name }),
    billCents: plan.billCents,
    partCents,
    categoryId: plan.category.id,
    bookingDate: plan.date,
    ...(label ? { label } : {}),
  }
  const owes = plan.ahead
    ? `- Rien dû à ${thirdParty(name)} avant le ${frenchDate(plan.date)}.`
    : `- Je dois ${euros((known?.iOweCents ?? 0) + partCents)} à ${thirdParty(name)}.`
  if (plan.monthly) {
    const charge = await api.send<ContactChargeDto>(
      'POST',
      '/api/contact-charges',
      body,
    )
    return [
      'Noté, chaque mois :',
      `- ${thirdParty(charge.name)} le ${charge.dayOfMonth} : facture ${euros(charge.billCents)}, ma part ${euros(charge.partCents)}`,
      owes,
      '',
      'Pour arrêter : « Arrêter » sur la carte « Chaque mois » de la personne, dans Dépenses partagées.',
    ].join('\n')
  }
  const saved = await api.send<TransactionDto>(
    'POST',
    '/api/receivables/debts',
    body,
  )
  return [
    'Noté :',
    `- ${transactionRef(saved)}`,
    owes,
    '',
    'Pour annuler : page de la personne dans Dépenses partagées.',
  ].join('\n')
}

export const paidForMeTool = defineTool({
  name: 'paid_for_me',
  title: 'Quelqu’un a payé pour moi',
  description:
    'Note a bill someone paid for the owner: his part is his spending (no account), what he owes them shows in owed_to_me. Not add_transaction. New names become contacts.',
  write: { idempotent: true },
  inputSchema: {
    contact: z.string().trim().min(1).max(60).describe('Who paid.'),
    bill: z.string().max(20).describe('Whole bill, euros, e.g. "80".'),
    part: z
      .string()
      .max(20)
      .describe('Owner’s part: "24" (euros), "30 %", "moitié" or "1/3".'),
    category: z.string().max(100).describe('Expense category.'),
    date: z
      .string()
      .regex(DATE_PATTERN)
      .optional()
      .describe('YYYY-MM-DD; ahead only if monthly. Default today.'),
    label: z.string().trim().min(1).max(255).optional(),
    monthly: z
      .boolean()
      .optional()
      .describe('Again each month on that day (« Chaque mois »).'),
    confirm: confirmSchema,
  },
  async run({ api, now }, args) {
    const debt = readDebt(args, parisToday(now()))
    const [contacts, categories] = await Promise.all([
      api.get<ContactDto[]>('/api/contacts', { archived: 'true' }),
      listCategories(api),
    ])
    const category = expenseCategory(categories, args.category)
    const known = pickContact(contacts, args.contact)
    const plan: Plan = {
      ...debt,
      known,
      name: known?.name ?? args.contact,
      label: args.label ?? category.name,
      category,
    }
    if (known) {
      const owed = await api.get<ContactOwedDto>(
        `/api/contacts/${known.id}/owed`,
      )
      if (alreadyNoted(owed, plan, plan.monthly)) return nothingToDo(plan)
    }
    if (args.confirm !== true) return previewText(plan)
    return save(api, plan, args.label)
  },
})
