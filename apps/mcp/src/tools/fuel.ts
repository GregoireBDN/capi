/**
 * `fuel_month` (#1155): the « Essence » shares from Claude. For each
 * contact fuel is shared with, this month and last month: the pot and its
 * fills by car, each side's part, what was noted (trips in the other car,
 * « + trajet », « Sans voiture ») and whether the month is already shared
 * out. Reads `GET /api/fuel/shares` and `GET /api/fuel/shares/:id/months`;
 * the shares themselves are set in Réglages › Voitures.
 */
import { z } from 'zod'
import type { ApiClient } from '../api/client.js'
import type {
  FuelMonthDto,
  FuelMonthsDto,
  FuelShareDto,
  FuelSharesDto,
} from '../api/types.js'
import {
  addMonths,
  euros,
  frenchDate,
  frenchMonth,
  parisToday,
  thirdParty,
} from '../format.js'
import { normalize } from './lookup.js'
import { defineTool, ToolInputError } from './tool.js'

export async function fuelShares(api: ApiClient): Promise<FuelShareDto[]> {
  return (await api.get<FuelSharesDto>('/api/fuel/shares')).shares
}

export async function fuelMonths(
  api: ApiClient,
  shareId: string,
): Promise<FuelMonthDto[]> {
  return (await api.get<FuelMonthsDto>(`/api/fuel/shares/${shareId}/months`))
    .months
}

/** The one named in `input` (exact, else the only partial match), else null. */
export function pickNamed<T extends { name: string }>(
  rows: readonly T[],
  input: string,
): T | null {
  const key = normalize(input)
  const exact = rows.filter((row) => normalize(row.name) === key)
  if (exact.length === 1) return exact[0] ?? null
  const partial = rows.filter((row) => normalize(row.name).includes(key))
  return partial.length === 1 ? (partial[0] ?? null) : null
}

/** The shares asked for: the one with `contact`, else every one. */
export function sharesWith(
  shares: FuelShareDto[],
  contact: string | undefined,
): FuelShareDto[] {
  if (shares.length === 0) {
    throw new ToolInputError(
      'Aucun partage d’essence : il se crée dans Réglages › Voitures.',
    )
  }
  if (contact === undefined) return shares
  const named = shares.map((share) => ({ ...share, name: share.contactName }))
  const share = pickNamed(named, contact)
  if (!share) {
    throw new ToolInputError(
      `Pas de partage d’essence avec « ${contact} » : ${shares.map((s) => thirdParty(s.contactName)).join(', ')}.`,
    )
  }
  return [share]
}

export function modeName(
  mode: FuelMonthDto['mode'],
  share: FuelShareDto,
): string {
  if (mode === 'half') return 'Moitié'
  if (mode === 'percent') {
    return `Partagé, ${(share.contactBps ?? 0) / 100} % pour ${thirdParty(share.contactName)}`
  }
  return mode === 'own_car' ? 'Chacun sa voiture' : 'Au km'
}

/** Who owes whom for the month, and the owner's part of the pot. */
export function partsLine(
  month: Pick<FuelMonthDto, 'potCents' | 'contactCents'>,
  contactName: string,
): string {
  const name = thirdParty(contactName)
  const mine = euros(month.potCents - month.contactCents)
  if (month.contactCents >= 0) {
    return `${name} me doit ${euros(month.contactCents)} · ma part ${mine}`
  }
  return `Je dois ${euros(-month.contactCents)} à ${name} · ma part ${mine}`
}

function carName(share: FuelShareDto, carId: string | null): string {
  const car = share.cars.find((c) => c.id === carId)
  return car ? thirdParty(car.name) : 'sans voiture'
}

function who(share: FuelShareDto, driver: 'me' | 'contact'): string {
  return driver === 'me' ? 'moi' : thirdParty(share.contactName)
}

function fillsLine(share: FuelShareDto, month: FuelMonthDto): string {
  const byCar = new Map<string | null, number>()
  for (const fill of month.fills) {
    byCar.set(fill.carId, (byCar.get(fill.carId) ?? 0) + fill.amountCents)
  }
  const cars = [...byCar].map(
    ([carId, cents]) => `${carName(share, carId)} ${euros(cents)}`,
  )
  const count = month.fills.length
  return `- Cagnotte : ${euros(month.potCents)} (${count} plein${count > 1 ? 's' : ''}${cars.length ? ` : ${cars.join(', ')}` : ''})`
}

function notedLines(share: FuelShareDto, month: FuelMonthDto): string[] {
  const lines = month.trips.map(
    (trip) =>
      `- Autre voiture : ${frenchDate(trip.tripOn)} · ${carName(share, trip.carId)} · ${trip.km} km · ${euros(trip.cents)}, prise par ${who(share, trip.borrower)}`,
  )
  const perKm = month.perKm
  if (!perKm) return lines
  const undeclared = perKm.undeclaredKm
    ? ` (dont ${perKm.undeclaredKm} km au compteur, moitié chacun)`
    : ''
  lines.push(
    `- Km : moi ${perKm.ownerKm}, ${thirdParty(share.contactName)} ${perKm.contactKm}${undeclared}`,
  )
  for (const extra of perKm.extras) {
    const habit = share.habits.find((h) => h.id === extra.habitId)
    const car = extra.carId ? ` dans ${carName(share, extra.carId)}` : ''
    lines.push(`- + trajet ${thirdParty(habit?.name ?? '?')}${car}`)
  }
  for (const away of perKm.away) {
    lines.push(`- Sans voiture : ${who(share, away.driver)}`)
  }
  return lines
}

function monthText(
  share: FuelShareDto,
  month: FuelMonthDto,
  current: string,
): string {
  const state = month.written
    ? 'partagé (dans Dépenses partagées, ne bouge plus)'
    : month.month === current
      ? 'en cours'
      : 'pas encore partagé'
  return [
    `${frenchMonth(month.month)} — ${state} · ${modeName(month.mode, share)}`,
    fillsLine(share, month),
    `- ${partsLine(month, share.contactName)}`,
    ...notedLines(share, month),
  ].join('\n')
}

function shareHeader(share: FuelShareDto): string {
  const cars = share.cars.map(
    (car) => `${thirdParty(car.name)} (${who(share, car.driver)})`,
  )
  const lines = [
    `Essence avec ${thirdParty(share.contactName)} · ${modeName(share.mode, share)}`,
    `Voitures : ${cars.length ? cars.join(', ') : 'aucune'}`,
  ]
  if (share.mode === 'per_km' && share.habits.length) {
    const habits = share.habits.map(
      (h) =>
        `${thirdParty(h.name)} ${h.km} km × ${h.timesPerMonth} (${who(share, h.driver)})`,
    )
    lines.push(`Trajets habituels : ${habits.join(', ')}`)
  }
  return lines.join('\n')
}

export const fuelMonthTool = defineTool({
  name: 'fuel_month',
  title: 'Essence partagée',
  description:
    '« Essence » shares: this and last month’s pot, parts, trips noted, shared out or not.',
  inputSchema: {
    contact: z.string().max(60).optional().describe('Who; default all.'),
  },
  async run({ api, now }, args) {
    const current = parisToday(now()).slice(0, 7)
    const wanted = [current, addMonths(current, -1)]
    const shares = sharesWith(await fuelShares(api), args.contact)
    const blocks = await Promise.all(
      shares.map(async (share) => {
        const months = (await fuelMonths(api, share.id)).filter((m) =>
          wanted.includes(m.month),
        )
        return [
          shareHeader(share),
          ...(months.length
            ? months.map((m) => monthText(share, m, current))
            : ['Aucun plein ce mois ni le mois dernier.']),
        ].join('\n\n')
      }),
    )
    return blocks.join('\n\n---\n\n')
  },
})
