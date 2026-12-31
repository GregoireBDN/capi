/**
 * Fuel shared with a contact (« Voitures », #963): what the web's and the
 * phone's screens say and check, the same in both. The split itself is the
 * API's (`fuel/split.ts`); only a pot redrawn while its mode is being chosen
 * is computed here, the way the API rounds.
 */

export type FuelMode = 'half' | 'percent' | 'own_car' | 'per_km'
export type Driver = 'me' | 'contact'

/** The latest month's pot, as the API gives it. */
export interface FuelPot {
  potCents: number
  contactCarCents: number
  contactTripsCents: number
  ownerTripsCents: number
  perKmContactCents: number
}

interface CarLike {
  id: string
  driver: Driver
}

/** Most km of one trip, most times a month, dearest toll (the API's bounds). */
export const KM_MAX = 5000
export const TIMES_MAX = 200
export const TOLL_MAX_CENTS = 100_000
/** A share moves 5 % at a time. */
export const BPS_STEP = 500

/** Half to even, as the API rounds. */
function halfEven(numerator: number, denominator: number): number {
  const quotient = Math.floor(numerator / denominator)
  const remainder = numerator - quotient * denominator
  if (remainder * 2 > denominator) return quotient + 1
  if (remainder * 2 < denominator) return quotient
  return quotient % 2 === 0 ? quotient : quotient + 1
}

/**
 * The contact's part of a pot for a mode, as the API's month end splits it:
 * « Voitures » redraws its bar with each mode.
 */
export function contactPartOf(
  pot: FuelPot,
  mode: FuelMode,
  contactBps: number | null,
): number {
  if (mode === 'half') return halfEven(pot.potCents, 2)
  if (mode === 'per_km') return pot.perKmContactCents
  if (mode === 'percent') {
    return halfEven(pot.potCents * (contactBps ?? 5_000), 10_000)
  }
  return Math.min(
    pot.potCents,
    pot.contactCarCents + pot.contactTripsCents - pot.ownerTripsCents,
  )
}

/** « Moitié » is the % tile at 50 %: three tiles for four modes. */
export function modeTile(mode: FuelMode): Exclude<FuelMode, 'half'> {
  return mode === 'half' ? 'percent' : mode
}

/**
 * The three ways of sharing, as « Comment partager ? » asks them in
 * Réglages › Voitures (the owner's choice, 2026-12-30), in that order.
 */
export const MODE_WORDS = {
  percent: 'Chacun sa part',
  own_car: 'Chacun sa voiture',
  per_km: 'Au km',
} as const

export const MODE_ORDER = ['percent', 'own_car', 'per_km'] as const

/** « 1 140 km », never broken. */
export function kmText(km: number): string {
  return `${km.toLocaleString('fr-FR')} km`
}

/** « 9 cts/km » from tenths of a cent. */
export function costPerKmText(costPerKm: number | null): string | null {
  if (costPerKm === null) return null
  const cents = costPerKm / 10
  return `${cents.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} cts/km`
}

/**
 * What Capi read of a car, said in its panel (Réglages › Voitures is a page
 * of settings and shows no figure, 2026-12-30): the km between its last
 * two odometer readings and what a km cost there; without readings, the
 * cost « Au km » uses now. Null when there is neither.
 */
export function carRead(car: {
  odometer: { km: number; costPerKm: number | null } | null
  costNow: number | null
}): { label: string; value: string } | null {
  if (car.odometer) {
    const cost = costPerKmText(car.odometer.costPerKm ?? car.costNow)
    return {
      label: 'Au compteur',
      value: [kmText(car.odometer.km), cost].filter(Boolean).join(' · '),
    }
  }
  const cost = costPerKmText(car.costNow)
  return cost ? { label: 'Coût utilisé', value: cost } : null
}

/** Tenths of a cent as typed: « 9,5 ». Empty without a cost. */
export function perKmInput(costPerKm: number | null): string {
  if (costPerKm === null) return ''
  return (costPerKm / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

/** « 9,5 » (cts/km) → 95 tenths of a cent; null when empty or wrong. */
export function parseCostPerKm(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (!/^\d{1,4}(\.\d)?$/.test(trimmed)) return null
  const [whole, tenth = '0'] = trimmed.split('.')
  const value = Number(whole) * 10 + Number(tenth)
  return value > 0 && value <= 10_000 ? value : null
}

/** « 3 » (cts/km of wear) → 30 tenths of a cent; 0 allowed (#1125). */
export function parseWearPerKm(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '0') return 0
  return parseCostPerKm(trimmed)
}

/** The km typed for a trip: whole, 1 to {@link KM_MAX}; null otherwise. */
export function parseKm(text: string): number | null {
  if (!/^\d{1,4}$/.test(text.trim())) return null
  const km = Number(text.trim())
  return km > 0 && km <= KM_MAX ? km : null
}

/** The km to save: one way, or there and back; at most the API's 5 000. */
export function kmOf(oneWay: number, roundTrip: boolean): string {
  return String(Math.min(KM_MAX, oneWay * (roundTrip ? 2 : 1)))
}

/** The car one usually drives, else the first; '' without a car. */
export function usualCar(cars: readonly CarLike[], driver: Driver): string {
  const car = cars.find((row) => row.driver === driver) ?? cars.at(0)
  return car?.id ?? ''
}

/** Whether a habitual trip can be saved. */
export function habitValid({
  name,
  carId,
  km,
}: {
  name: string
  carId: string
  km: number
}): boolean {
  return name.trim() !== '' && carId !== '' && km > 0 && km <= KM_MAX
}

/** The km a month of someone's habitual trips. */
export function habitKm(
  habits: readonly { driver: Driver; km: number; timesPerMonth: number }[],
  driver: Driver,
): number {
  return habits
    .filter((habit) => habit.driver === driver)
    .reduce((sum, habit) => sum + habit.km * habit.timesPerMonth, 0)
}

interface CategoryLike {
  name: string
  kind: string
}

const FUEL_NAME = /carbu|essence|gasoil|diesel|fuel/i
const FUEL_FIRST = /carbu|essence|gasoil|diesel|fuel|plein/i

/** Whether a category's name says fuel: picked at the start. */
export function looksLikeFuel(category: { name: string }): boolean {
  return FUEL_NAME.test(category.name)
}

/** The expense categories, fuel-like names first (Carburant, Essence…). */
export function fuelCandidates<TCategory extends CategoryLike>(
  categories: readonly TCategory[],
): TCategory[] {
  const first = (category: TCategory) => FUEL_FIRST.test(category.name)
  return categories
    .filter((category) => category.kind === 'expense')
    .sort((a, b) => Number(first(b)) - Number(first(a)))
}

/** The categories once one is tapped; a pot keeps one at least (null). */
export function toggledCategories(
  chosen: readonly string[],
  id: string,
): string[] | null {
  const next = chosen.includes(id)
    ? chosen.filter((other) => other !== id)
    : [...chosen, id]
  return next.length > 0 ? next : null
}

/** A month's last day, `YYYY-MM-DD`. */
export function lastDayOf(month: string): string {
  const [year, m] = month.split('-').map(Number)
  const day = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(day).padStart(2, '0')}`
}

/** The day a trip noted in `month` starts on: today in it, else its last. */
export function tripDay(month: string, today: string): string {
  return today.startsWith(month) ? today : lastDayOf(month)
}

/** Whether an expense is a fill of a pot that has `cars` cars at least. */
export function fillShare<
  TShare extends { categoryIds: readonly string[]; cars: readonly unknown[] },
>(
  shares: readonly TShare[],
  item: { amountCents: number; categoryId: string | null },
  cars: number,
): TShare | null {
  const { categoryId } = item
  if (item.amountCents >= 0 || categoryId === null) return null
  return (
    shares.find(
      (share) =>
        share.cars.length >= cars && share.categoryIds.includes(categoryId),
    ) ?? null
  )
}

/** « 87 630 » as typed for an odometer: digits only, seven at most. */
export function odometerInput(text: string): string {
  return text.replace(/\D/g, '').slice(0, 7)
}

/** Why an odometer was refused for being lower than the one before. */
export function odometerTooLow(previousKm: number | null): string {
  return previousKm === null
    ? 'Compteur trop bas, vérifiez-le'
    : `Compteur trop bas : ${previousKm.toLocaleString('fr-FR')} km la dernière fois`
}

/**
 * « 8 Rue de la Paix 75002 Paris » → the street, then « 75002 Paris », so
 * a whole address reads on a phone (the owner, #1125). A label without a
 * postcode stays on one line.
 */
export function addressLines(label: string): [string, string | null] {
  const match = /^(.*\S)\s+(\d{5}\s.*)$/.exec(label)
  return match ? [match[1], match[2]] : [label, null]
}

/** Shortest address worth asking about (the API's bound), and the wait. */
export const PLACE_TEXT_MIN = 3
export const PLACE_PACE_MS = 350
