/**
 * `owed_to_me` (#359): what people owe the owner and what he owes them,
 * as two lists per person with the net position both ways and the offsets
 * to propose (#484), with this month's repayments expected from shared
 * recurring items. Read only.
 */
import { z } from 'zod'
import type {
  ContactDto,
  ContactOwedDto,
  ExpectedRepaymentDto,
  OffsetProposalDto,
  OwedContactRowDto,
  OwedListDto,
  OwedSummaryDto,
  ReceivableDto,
} from '../api/types.js'
import {
  euros,
  frenchDate,
  frenchMonth,
  THIRD_PARTY_NOTE,
  thirdParty,
  writtenBy,
} from '../format.js'
import type { ApiClient } from '../api/client.js'
import { unlessModuleOff } from '../api/modules.js'
import { normalize } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'

/**
 * The contacts to share a subscription with (#930), every one when
 * `sharing`; refused while the shared expenses module is off (#982).
 */
export async function sharingContacts(
  api: ApiClient,
  sharing: boolean,
): Promise<ContactDto[]> {
  if (!sharing) return []
  const contacts = await api
    .get<ContactDto[]>('/api/contacts', { archived: 'true' })
    .catch(unlessModuleOff(null))
  if (contacts) return contacts
  throw new ToolInputError(
    'Le module Dépenses partagées est coupé dans Capi (Réglages › Modules) : rien ne se partage. Rien n’a été modifié.',
  )
}

/** The person `input` names among the contacts (exact, then partial). */
export function pickContact(
  contacts: ContactDto[],
  input: string,
): ContactDto | null {
  const key = normalize(input)
  const exact = contacts.filter((c) => normalize(c.name) === key)
  if (exact.length === 1) return exact[0] ?? null
  const partial = contacts.filter((c) => normalize(c.name).includes(key))
  if (partial.length === 1) return partial[0] ?? null
  if (partial.length > 1) {
    throw new ToolInputError(
      `Plusieurs personnes correspondent à « ${input} » : ${partial.map((c) => thirdParty(c.name)).join(', ')}. Précisez le nom.`,
    )
  }
  return null
}

function age(row: OwedContactRowDto): string {
  if (row.oldestOpenDate === null) return ''
  const days = row.oldestOpenDays ?? 0
  return ` · depuis le ${frenchDate(row.oldestOpenDate)} (${days} jour${days > 1 ? 's' : ''})`
}

/** The net position with someone owed both ways (#484), else nothing. */
function net(row: OwedContactRowDto): string {
  if (Math.abs(row.netCents) === row.owedCents) return ''
  if (row.netCents === 0) return ' · net : quittes'
  return row.netCents > 0
    ? ` · net : ${thirdParty(row.name)} vous doit ${euros(row.netCents)}`
    : ` · net : vous devez ${euros(-row.netCents)} à ${thirdParty(row.name)}`
}

function offerLine(offer: OffsetProposalDto): string {
  return `- ${thirdParty(offer.contactName)} : ${euros(offer.amountCents)} de chaque côté (on lui doit ${euros(offer.iOweCents)}, il doit ${euros(offer.owedToMeCents)})`
}

function listLines(list: OwedListDto): string[] {
  if (list.contacts.length === 0) return ['- personne']
  const lines = list.contacts.map(
    (row) =>
      `- ${thirdParty(row.name)}${row.linked ? ' (relié à son compte Capi)' : ''} : ${euros(row.owedCents)} (${row.openCount} dépense${row.openCount > 1 ? 's' : ''}${age(row)})${net(row)}${row.newCount > 0 ? ` · ${row.newCount} nouvelle${row.newCount > 1 ? 's' : ''} à confirmer` : ''}`,
  )
  if (list.settled.length > 0) {
    lines.push(
      `Tout réglé : ${list.settled.map((r) => thirdParty(r.name)).join(', ')}`,
    )
  }
  return lines
}

function expectedLine(item: ExpectedRepaymentDto): string {
  const status =
    item.status === 'received'
      ? 'reçu'
      : item.status === 'partial'
        ? `reçu ${euros(item.receivedCents)}`
        : `attendu le ${frenchDate(item.date)}`
  return `- ${thirdParty(item.contactName)} · ${thirdParty(item.name)} : ${euros(item.expectedCents)} (${status})`
}

/** One open or settled item, with its id (what link_repayment takes). */
export function itemLine(item: ReceivableDto): string {
  // What was settled: repaid and the part let go (#437).
  const offsetCents = item.payments
    .filter((p) => p.offsetId !== null)
    .reduce((total, p) => total + p.amountCents, 0)
  // What the linked person settled on their side (#561).
  const mirroredCents = item.payments
    .filter((p) => p.mirrored)
    .reduce((total, p) => total + p.amountCents, 0)
  const settled = [
    item.repaidCents > 0
      ? `reçu ${euros(item.repaidCents)}${offsetCents > 0 ? ` dont ${euros(offsetCents)} compensés` : ''}${mirroredCents > 0 ? ` dont ${euros(mirroredCents)} réglés de son côté` : ''}`
      : null,
    item.forgivenCents > 0 ? `abandonné ${euros(item.forgivenCents)}` : null,
  ].filter(Boolean)
  const detail = settled.length > 0 ? ` (${settled.join(', ')})` : ''
  const state =
    item.state === 'forgiven'
      ? item.forgivenCents < item.amountCents
        ? `abandonné${detail}`
        : 'abandonné'
      : item.state === 'repaid'
        ? 'remboursé'
        : `reste ${euros(item.leftCents)}${detail}`
  // His part of an income he shares (#950), else the bill paid for him.
  const bill = item.income
    ? ` · sa part du revenu de ${euros(item.expenseCents)}`
    : item.billCents !== null
      ? ` · addition ${euros(item.billCents)}`
      : ''
  return `- ${frenchDate(item.bookingDate)} · ${thirdParty(item.label)} · ${item.category?.name ?? 'sans catégorie'} · ${euros(item.amountCents)}${bill} · ${state}${sharedText(item)} · id ${item.id}`
}

/** What a linked person said about an item (#561), else nothing. */
function sharedText(item: ReceivableDto): string {
  const shared = item.shared
  if (!shared) return ''
  if (shared.removed) return ` · retiré par ${thirdParty(shared.otherName)}`
  const answer =
    shared.state === 'accepted'
      ? 'd’accord'
      : shared.state === 'disputed'
        ? `contesté : ${writtenBy(shared.disputeNote, shared.otherName)}`
        : shared.notedBy === 'me'
          ? 'pas encore vu'
          : 'nouveau, à confirmer'
  return shared.notedBy === 'me'
    ? ` · partagé avec ${thirdParty(shared.otherName)} (${thirdParty(shared.title)}) : ${answer}`
    : ` · noté par ${thirdParty(shared.otherName)} : ${answer}`
}

export const owedToMeTool = defineTool({
  name: 'owed_to_me',
  title: 'Ce qu’on me doit et ce que je dois',
  description:
    'Money owed between the owner and others, per person both ways (oldest item’s age, net, links), offsets to propose (in the app), this month’s expected repayments. With `contact`: open items with ids (link_repayment). Outside net worth; a linked repayment is neither income nor spending.',
  inputSchema: {
    contact: z
      .string()
      .max(60)
      .optional()
      .describe('A person’s name, for their detail.'),
  },
  async run({ api }, args) {
    if (args.contact !== undefined) {
      const contacts = await api.get<ContactDto[]>('/api/contacts', {
        archived: 'true',
      })
      const contact = pickContact(contacts, args.contact)
      if (!contact) {
        throw new ToolInputError(
          `Personne inconnue : « ${args.contact} ». Contacts : ${contacts.map((c) => thirdParty(c.name)).join(', ') || 'aucun'}.`,
        )
      }
      const detail = await api.get<ContactOwedDto>(
        `/api/contacts/${contact.id}/owed`,
      )
      const section = (
        title: string,
        dir: ContactOwedDto['owedToMe'],
      ): string[] => [
        `${title} : ${euros(dir.totals.openCents)} (en tout ${euros(dir.totals.totalCents)}, remboursé ${euros(dir.totals.repaidCents)}, abandonné ${euros(dir.totals.forgivenCents)})`,
        ...(dir.open.length > 0 ? dir.open.map(itemLine) : ['- rien d’ouvert']),
        ...(dir.history.length > 0
          ? ['Historique :', ...dir.history.slice(0, 10).map(itemLine)]
          : []),
      ]
      const balance = detail.contact.owedToMeCents - detail.contact.iOweCents
      const link = detail.contact.link
      return [
        `${thirdParty(detail.contact.name)}${
          link === null
            ? ''
            : link.state === 'linked'
              ? ` (relié au compte Capi de ${thirdParty(link.userName ?? '?')} : ce que l’un note, l’autre le voit)`
              : ' (demande de liaison envoyée, en attente)'
        }`,
        `Net : ${
          balance === 0
            ? 'quittes'
            : balance > 0
              ? `${thirdParty(detail.contact.name)} vous doit ${euros(balance)}`
              : `vous devez ${euros(-balance)} à ${thirdParty(detail.contact.name)}`
        }${detail.contact.alwaysOffset ? ' (toujours compenser)' : ''}`,
        ...(detail.offer
          ? [
              `À compenser : ${euros(detail.offer.amountCents)} de chaque côté (« Compenser » dans l’app)`,
            ]
          : []),
        '',
        ...section(`Il vous doit`, detail.owedToMe),
        // Noted by the linked person, not linked to an expense yet (#705).
        ...(detail.pendingClaims.length > 0
          ? [
              'Noté par l’autre, à relier à une de vos dépenses (dans l’app) :',
              ...detail.pendingClaims.map(
                (claim) =>
                  `- ${frenchDate(claim.bookedOn)} · ${writtenBy(claim.title, claim.otherName)} · ${euros(claim.amountCents)} · ${
                    claim.state === 'accepted'
                      ? 'd’accord'
                      : claim.state === 'disputed'
                        ? `contesté : ${thirdParty(claim.disputeNote)}`
                        : 'nouveau'
                  }${claim.guess ? ` · sans doute ${thirdParty(claim.guess.label)} du ${frenchDate(claim.guess.bookingDate)}` : ''}`,
              ),
            ]
          : []),
        '',
        ...section(`Vous lui devez`, detail.iOwe),
        ...(detail.offsets.length > 0
          ? [
              '',
              'Compensations :',
              ...detail.offsets
                .slice(0, 10)
                .map(
                  (o) =>
                    `- ${frenchDate(o.offsetOn)} : ${euros(o.amountCents)} de chaque côté${o.automatic ? ' (automatique)' : ''}`,
                ),
            ]
          : []),
        ...(detail.sharedItems.length > 0
          ? ['', 'Partagé chaque mois :', ...detail.sharedItems.map(sharedLine)]
          : []),
        ...(detail.expected.length > 0
          ? ['Attendu ce mois-ci :', ...detail.expected.map(expectedLine)]
          : []),
        '',
        THIRD_PARTY_NOTE,
      ].join('\n')
    }

    const summary = await api.get<OwedSummaryDto>('/api/owed')
    const expected = summary.expected
    const expectedTotal = expected.reduce(
      (total, item) => total + item.expectedCents,
      0,
    )
    return [
      `Ce qu’on me doit : ${euros(summary.owedToMe.totalCents)}`,
      ...listLines(summary.owedToMe),
      '',
      `Ce que je dois : ${euros(summary.iOwe.totalCents)}`,
      ...listLines(summary.iOwe),
      ...(summary.offers.length > 0
        ? ['', 'À compenser :', ...summary.offers.map(offerLine)]
        : []),
      ...(summary.linkRequests.length > 0
        ? [
            '',
            'Demandes de liaison (à accepter dans l’app) :',
            ...summary.linkRequests.map((r) => `- ${thirdParty(r.fromName)}`),
          ]
        : []),
      ...(expected.length > 0
        ? [
            '',
            `Remboursements attendus en ${frenchMonth(summary.month)} : ${euros(expectedTotal)}`,
            ...expected.map(expectedLine),
          ]
        : []),
      '',
      'Les deux listes se compensent seulement quand le propriétaire le choisit (« Compenser » dans l’app) ; elles restent hors du patrimoine. Le détail d’une personne : owed_to_me avec contact.',
      THIRD_PARTY_NOTE,
    ].join('\n')
  },
})

/**
 * One line of « Partagé chaque mois » : a shared recurring item and its
 * share, or a charge the contact pays every month (#1027), the owner's
 * part on its day.
 */
function sharedLine(item: ContactOwedDto['sharedItems'][number]): string {
  if (item.share === null) {
    const day =
      item.dayOfMonth === null || item.dayOfMonth >= 31
        ? 'le dernier jour'
        : `le ${item.dayOfMonth}`
    return `- ${thirdParty(item.name)} : payé par ce contact, vous lui devez ${euros(item.monthlyCents)} ${day} de chaque mois`
  }
  const { bps, amountCents, from } = item.share
  return `- ${thirdParty(item.name)} : ${bps !== null ? `${bps / 100} %` : euros(amountCents ?? 0)} depuis le ${frenchDate(from)}`
}
