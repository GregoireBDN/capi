/** set_invested_amount and create_investment_account (#104). */
import { z } from 'zod'
import type {
  InvestedBaseDto,
  InvestedBasePreviewDto,
  InvestedFiguresDto,
  SetInvestedBaseDto,
} from '../api/types.js'
import {
  centsToText,
  euros,
  frenchDate,
  parisToday,
  parseEuros,
  percent,
  signedEuros,
} from '../format.js'
import { ACCOUNT_TYPE_LABELS } from './labels.js'
import { DATE_PATTERN, listAccounts } from './lookup.js'
import {
  findSameName,
  INVESTMENT_TYPE_DESCRIPTION,
  INVESTMENT_TYPES,
  resolveInvestmentAccount,
  typeHint,
} from './investments.js'
import { defineTool, ToolInputError } from './tool.js'
import { confirmSchema, PREVIEW_FOOTER, PREVIEW_HEADER } from './write.js'

// ---------------------------------------------------------------------------
// set_invested_amount
// ---------------------------------------------------------------------------

/** « investi 5 000,00 €, résultat -2 000,00 € (-40 %) ». */
function investedFiguresText(figures: InvestedFiguresDto): string {
  if (figures.contributionsCents === null) return 'investi inconnu'
  const gain =
    figures.gainCents === null
      ? ''
      : `, résultat ${signedEuros(figures.gainCents)}${
          figures.returnRate === null ? '' : ` (${percent(figures.returnRate)})`
        }`
  return `investi ${euros(figures.contributionsCents)}${gain}`
}

/** « 5 000,00 € au 30/06/2026 », or « aucun ». */
function baseText(base: InvestedBaseDto | null): string {
  return base ? `${euros(base.amountCents)} au ${frenchDate(base.on)}` : 'aucun'
}

/** What else makes the invested amount: transfers linked, unknown amounts. */
function linkedNote(figures: InvestedFiguresDto): string[] {
  const lines: string[] = []
  if (figures.investedBase && figures.linkedTransfersCount > 0) {
    lines.push(
      `S'y ajoutent ${figures.linkedTransfersCount} virement(s) lié(s) depuis le ${frenchDate(figures.investedBase.on)}.`,
    )
  }
  if (figures.unknownCostCount > 0) {
    lines.push(
      `Dont ${figures.unknownCostCount} virement(s) de montant inconnu, non compté(s) dans l'investi.`,
    )
  }
  return lines
}

export const setInvestedAmountTool = defineTool({
  name: 'set_invested_amount',
  title: 'Montant investi d’un placement',
  description:
    'Set what the owner invested in a non-crypto investment account up to a day (« Investi au … »), so its result and rate show; transfers linked to it after that day add on top.',
  write: { idempotent: true },
  inputSchema: {
    account: z
      .string()
      .max(100)
      .describe('Investment account name (list_investment_accounts).'),
    amount: z
      .string()
      .max(20)
      .describe(
        'Total invested up to that day in euros as text, fees included, e.g. "5 000". Copy the owner\'s figure; never compute it.',
      ),
    until: z
      .string()
      .regex(DATE_PATTERN)
      .describe(
        "Day the amount was right, YYYY-MM-DD, not after today (a statement's date): transfers linked after it add on top.",
      ),
    confirm: confirmSchema,
  },
  async run({ api, now }, args) {
    const account = await resolveInvestmentAccount(api, args.account)
    // A crypto account's cost follows its coins (#373).
    if (account.type === 'crypto') {
      throw new ToolInputError(
        `${account.name} est un compte crypto : son montant investi est le coût de ses cryptos, suivi d'une plateforme au wallet et retour, sans rien saisir. Le prix de revient des cryptos venues d'ailleurs se donne dans l'application, page du compte › « À préciser ». Rien n'a été modifié.`,
      )
    }
    const parsed = parseEuros(args.amount)
    if (!parsed || parsed.sign === '-') {
      throw new ToolInputError(
        `Montant « ${args.amount} » invalide : un montant en euros positif (ex. 5 000). Rien n'a été modifié.`,
      )
    }
    const today = parisToday(now())
    if (args.until > today) {
      throw new ToolInputError(
        `Le ${frenchDate(args.until)} est dans le futur : la date ne peut pas être après aujourd'hui (${frenchDate(today)}). Rien n'a été modifié.`,
      )
    }
    const body: SetInvestedBaseDto = {
      amountCents: parsed.cents,
      on: args.until,
    }
    const preview = await api.send<InvestedBasePreviewDto>(
      'POST',
      `/api/accounts/${account.id}/invested-base/preview`,
      body,
    )
    const previous = preview.current.investedBase
    if (
      previous &&
      previous.amountCents === body.amountCents &&
      previous.on === body.on
    ) {
      return [
        `Rien à modifier : ${account.name} a déjà ${baseText(previous)} comme montant investi.`,
        `Aujourd'hui : ${investedFiguresText(preview.current)}.`,
        ...linkedNote(preview.current),
      ].join('\n')
    }
    const details = [
      `Montant investi de base : ${baseText(previous)} → ${baseText(preview.next.investedBase)}.`,
      `Avant : ${investedFiguresText(preview.current)}.`,
      `Après : ${investedFiguresText(preview.next)}.`,
      ...linkedNote(preview.next),
    ]
    if (args.confirm !== true) {
      return [
        PREVIEW_HEADER,
        account.name,
        ...details,
        '',
        PREVIEW_FOOTER,
      ].join('\n')
    }
    const saved = await api.send<InvestedFiguresDto>(
      'PUT',
      `/api/accounts/${account.id}/invested-base`,
      body,
    )
    return [
      `${account.name} : montant investi enregistré, ${investedFiguresText(saved)}.`,
      ...linkedNote(saved),
      '',
      previous
        ? `Pour revenir à l'ancien montant : set_invested_amount account "${account.name}", amount "${centsToText(previous.amountCents)}", until "${previous.on}", confirm: true.`
        : "Pour le retirer : dans l'application, page du compte › « Modifier » le montant investi › « Retirer » ; aucun outil MCP ne supprime.",
    ].join('\n')
  },
})

// ---------------------------------------------------------------------------
// create_investment_account
// ---------------------------------------------------------------------------

export const createInvestmentAccountTool = defineTool({
  name: 'create_investment_account',
  title: 'Préparer un compte de placement',
  description: `Check a new investment account before the owner creates it in the app (Comptes → Ajouter un compte; writes nothing): whether the name exists and the fields to enter.`,
  inputSchema: {
    name: z
      .string()
      .min(1)
      .max(100)
      .describe('Account name, e.g. "PEA Banque Test".'),
    type: z.enum(INVESTMENT_TYPES).describe(INVESTMENT_TYPE_DESCRIPTION),
    institution: z
      .string()
      .max(100)
      .optional()
      .describe('Bank, insurer or platform, e.g. "Assureur Test".'),
  },
  async run({ api }, args) {
    const name = args.name.trim()
    const accounts = await listAccounts(api)
    const same = findSameName(accounts, name)
    if (same) {
      const state = same.archivedAt
        ? "archivé : restaurez-le dans l'application (Comptes) plutôt que d'en créer un autre"
        : 'ouvert : utilisez-le'
      return `Un compte « ${same.name} » existe déjà (${ACCOUNT_TYPE_LABELS[same.type]}${same.institution ? `, ${same.institution}` : ''}), ${state}. Rien n'a été créé.`
    }
    const institution = args.institution?.trim()
    return [
      `Aucun compte « ${name} » : à créer dans l'application (les jetons d'accès ne créent pas de compte).`,
      "Dans l'application, Comptes → Ajouter un compte :",
      `- Nom : ${name}`,
      `- Type : ${typeHint(args.type)}`,
      ...(institution ? [`- Établissement : ${institution}`] : []),
      ...(args.type === 'crypto'
        ? [
            "- Pour un export Binance ou Coinbase, préférez une source « Plateforme » et l'import du fichier dans l'application ; pour un portefeuille, « Portefeuille » avec ses clés publiques. sync_crypto_holdings ne sert qu'aux comptes en « Saisie manuelle » (autres exports, relevés).",
          ]
        : []),
      '',
      "Demandez au propriétaire de le créer, puis relancez list_investment_accounts. Rien n'a été créé.",
    ].join('\n')
  },
})
