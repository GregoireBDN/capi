/**
 * `note_fuel_trip` (#1155): what the « Essence » share's month needs noted,
 * from Claude. « J’ai pris l’autre voiture » (`POST /fuel/shares/:id/trips`,
 * « Chacun sa voiture »), « Un trajet de plus » (`.../extras`) and « Sans
 * voiture » (`.../away`), both « Au km ». Preview first, `confirm: true`
 * with the preview's id to write. A month already shared out is never
 * changed; removing what was noted stays in the app.
 */
import { z } from 'zod'
import { ApiError } from '../api/client.js'
import type { ApiClient } from '../api/client.js'
import type {
  CarDto,
  FuelMonthDto,
  FuelMonthsDto,
  FuelShareDto,
} from '../api/types.js'
import {
  euros,
  frenchDate,
  frenchMonth,
  parisToday,
  thirdParty,
} from '../format.js'
import {
  fuelMonths,
  fuelShares,
  modeName,
  partsLine,
  pickNamed,
  sharesWith,
} from './fuel.js'
import { DATE_PATTERN } from './lookup.js'
import { divideHalfEven } from './owed-writes.js'
import { defineTool, ToolInputError } from './tool.js'
import { confirmSchema, PREVIEW_FOOTER, PREVIEW_HEADER } from './write.js'

/** Most km of one trip (`TRIP_KM_MAX` of the API). */
const TRIP_KM_MAX = 5000

type Kind = 'other_car' | 'extra' | 'away'

interface Args {
  contact?: string
  kind: Kind
  car?: string
  km?: number
  date?: string
  trip?: string
  who?: 'me' | 'contact'
}

/** What will be sent, and how the preview says it. */
interface Plan {
  share: FuelShareDto
  month: string
  path: string
  body: Record<string, unknown>
  says: string
  /** « Chacun sa voiture »: the contact's part after, computed as the API does. */
  after?: (before: FuelMonthDto | undefined) => number
}

const NEEDS: Record<Kind, FuelShareDto['mode']> = {
  other_car: 'own_car',
  extra: 'per_km',
  away: 'per_km',
}

function oneShare(shares: FuelShareDto[], contact?: string): FuelShareDto {
  const found = sharesWith(shares, contact)
  if (found.length > 1) {
    throw new ToolInputError(
      `Avec qui ? ${found.map((s) => thirdParty(s.contactName)).join(', ')} (contact).`,
    )
  }
  return found[0] as FuelShareDto
}

function pickCar(share: FuelShareDto, input: string | undefined): CarDto {
  const car = input === undefined ? null : pickNamed(share.cars, input)
  if (!car) {
    throw new ToolInputError(
      `Quelle voiture ? ${share.cars.map((c) => thirdParty(c.name)).join(', ') || 'aucune dans Réglages › Voitures'} (car).`,
    )
  }
  return car
}

function other(driver: 'me' | 'contact'): 'me' | 'contact' {
  return driver === 'me' ? 'contact' : 'me'
}

/** « Chacun sa voiture » (`fuel/split.ts`): their car's fills, trips moved, capped at the pot. */
function ownCarPart(
  share: FuelShareDto,
  month: FuelMonthDto | undefined,
  added: { cents: number; borrower: 'me' | 'contact' },
): number {
  const driverOf = (carId: string | null) =>
    share.cars.find((c) => c.id === carId)?.driver
  const fills = month?.fills ?? []
  const pot = fills.reduce((sum, f) => sum + f.amountCents, 0)
  const theirCar = fills
    .filter((f) => driverOf(f.carId) === 'contact')
    .reduce((sum, f) => sum + f.amountCents, 0)
  const trips = [...(month?.trips ?? []), added].reduce(
    (sum, t) => sum + (t.borrower === 'contact' ? t.cents : -t.cents),
    0,
  )
  return Math.min(pot, theirCar + trips)
}

function otherCarPlan(share: FuelShareDto, args: Args, day: string): Plan {
  const car = pickCar(share, args.car)
  if (args.km === undefined) throw new ToolInputError('Combien de km ? (km)')
  const borrower = other(car.driver)
  const cents =
    car.costPerKm === null ? 0 : divideHalfEven(args.km * car.costPerKm, 10)
  const cost =
    car.costPerKm === null
      ? 'sans coût au km saisi (Réglages › Voitures) : ne change rien'
      : euros(cents)
  const taker = borrower === 'me' ? 'moi' : thirdParty(share.contactName)
  return {
    share,
    month: day.slice(0, 7),
    path: 'trips',
    body: { carId: car.id, tripOn: day, km: args.km },
    says: `J’ai pris l’autre voiture : ${thirdParty(car.name)} le ${frenchDate(day)}, ${args.km} km, prise par ${taker} · ${cost}`,
    after: (before) => ownCarPart(share, before, { cents, borrower }),
  }
}

function extraPlan(share: FuelShareDto, args: Args, month: string): Plan {
  const habit =
    args.trip === undefined ? null : pickNamed(share.habits, args.trip)
  if (!habit) {
    throw new ToolInputError(
      `Quel trajet ? ${share.habits.map((h) => thirdParty(h.name)).join(', ') || 'aucun trajet habituel dans Réglages › Voitures'} (trip).`,
    )
  }
  const car = args.car === undefined ? null : pickCar(share, args.car)
  const inCar =
    car && car.id !== habit.carId ? ` dans ${thirdParty(car.name)}` : ''
  return {
    share,
    month,
    path: 'extras',
    body: {
      habitId: habit.id,
      month,
      ...(inCar && car ? { carId: car.id } : {}),
    },
    says: `Un trajet de plus en ${frenchMonth(month)} : ${thirdParty(habit.name)} (${habit.km} km)${inCar}`,
  }
}

function awayPlan(share: FuelShareDto, args: Args, month: string): Plan {
  if (!args.who) throw new ToolInputError('Qui était sans voiture ? (who)')
  const name = args.who === 'me' ? 'moi' : thirdParty(share.contactName)
  return {
    share,
    month,
    path: 'away',
    body: { month, driver: args.who },
    says: `Sans voiture en ${frenchMonth(month)} : ${name}`,
  }
}

function planFor(share: FuelShareDto, args: Args, day: string): Plan {
  if (share.mode !== NEEDS[args.kind]) {
    throw new ToolInputError(
      `Le partage avec ${thirdParty(share.contactName)} est en « ${modeName(share.mode, share)} » : ${args.kind === 'other_car' ? 'l’autre voiture se note en « Chacun sa voiture »' : 'trajets en plus et « Sans voiture » se notent en « Au km »'}. Rien n’a été modifié.`,
    )
  }
  if (args.kind === 'other_car') return otherCarPlan(share, args, day)
  const month = day.slice(0, 7)
  return args.kind === 'extra'
    ? extraPlan(share, args, month)
    : awayPlan(share, args, month)
}

function sharedOut(month: string): ToolInputError {
  return new ToolInputError(
    `${frenchMonth(month)} est déjà partagé (dans Dépenses partagées) : il ne bouge plus. Rien n’a été modifié.`,
  )
}

function previewText(plan: Plan, before: FuelMonthDto | undefined): string {
  const name = plan.share.contactName
  const was = before ?? { potCents: 0, contactCents: 0 }
  const after = plan.after
    ? `Après : ${partsLine({ potCents: was.potCents, contactCents: plan.after(before) }, name)}`
    : 'Après : Capi recalcule les km de chacun à l’enregistrement.'
  return [
    PREVIEW_HEADER,
    `Essence avec ${thirdParty(name)}`,
    plan.says,
    `Avant (${frenchMonth(plan.month)}) : ${partsLine(was, name)}`,
    after,
    '',
    PREVIEW_FOOTER,
  ].join('\n')
}

async function save(
  api: ApiClient,
  plan: Plan,
  before: FuelMonthDto | undefined,
): Promise<string> {
  let months: FuelMonthDto[]
  try {
    const path = `/api/fuel/shares/${plan.share.id}/${plan.path}`
    months = (await api.send<FuelMonthsDto>('POST', path, plan.body)).months
  } catch (error) {
    if (error instanceof ApiError && error.status === 409)
      throw sharedOut(plan.month)
    throw error
  }
  const name = plan.share.contactName
  const now = months.find((m) => m.month === plan.month)
  return [
    `Noté : ${plan.says}`,
    `${frenchMonth(plan.month)} : avant ${partsLine(before ?? { potCents: 0, contactCents: 0 }, name)}`,
    `Maintenant : ${now ? partsLine(now, name) : 'rien à partager'}`,
    '',
    'Pour l’enlever : la ligne « Essence » du mois sur la page de la personne, dans Dépenses partagées.',
  ].join('\n')
}

export const noteFuelTripTool = defineTool({
  name: 'note_fuel_trip',
  title: 'Noter un trajet (essence)',
  description:
    'Note in a fuel share’s month: other_car (« J’ai pris l’autre voiture »), extra (a habitual trip once more), away (« Sans voiture »).',
  write: { idempotent: false },
  inputSchema: {
    contact: z.string().max(60).optional().describe('If several shares.'),
    kind: z.enum(['other_car', 'extra', 'away']),
    car: z.string().max(60).optional().describe('Car taken (other_car).'),
    km: z.number().int().min(1).max(TRIP_KM_MAX).optional(),
    date: z
      .string()
      .regex(DATE_PATTERN)
      .optional()
      .describe('Day; extra/away: its month. Default today.'),
    trip: z.string().max(60).optional().describe('Habitual trip (extra).'),
    who: z.enum(['me', 'contact']).optional().describe('away: who.'),
    confirm: confirmSchema,
  },
  async run({ api, now }, args) {
    const today = parisToday(now())
    const day = args.date ?? today
    if (day > today) {
      throw new ToolInputError(
        `Le ${frenchDate(day)} est dans le futur : rien n’a été modifié.`,
      )
    }
    const share = oneShare(await fuelShares(api), args.contact)
    const plan = planFor(share, args, day)
    const before = (await fuelMonths(api, share.id)).find(
      (m) => m.month === plan.month,
    )
    if (before?.written) throw sharedOut(plan.month)
    if (
      args.kind === 'away' &&
      before?.perKm?.away.some((a) => a.driver === args.who)
    ) {
      return `Rien à modifier : « Sans voiture » est déjà noté en ${frenchMonth(plan.month)}.`
    }
    if (args.confirm !== true) return previewText(plan, before)
    return save(api, plan, before)
  },
})
