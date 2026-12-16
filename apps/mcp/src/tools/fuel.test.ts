// « Essence » from Claude (#1155): fuel_month reads this and last month of
// each share; note_fuel_trip previews, writes only with the preview's id,
// sends the route the share's mode takes and never touches a month already
// shared out. Synthetic names and amounts only.
import { describe, expect, it } from 'vitest'
import type {
  CarDto,
  FuelMonthDto,
  FuelShareDto,
  HabitDto,
} from '../api/types.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'

const OWN = '00000000-0000-4000-8000-0000000000a1'
const KM = '00000000-0000-4000-8000-0000000000a2'
const MINE = '00000000-0000-4000-8000-0000000000c1'
const THEIRS = '00000000-0000-4000-8000-0000000000c2'
const WORK = '00000000-0000-4000-8000-0000000000b1'

const car = (over: Partial<CarDto>): CarDto => ({
  id: MINE,
  name: 'Voiture A',
  driver: 'me',
  costPerKm: 90,
  wearPerKm: null,
  costNow: 90,
  costMeasured: false,
  costRead: false,
  odometer: null,
  ...over,
})

const cars = [
  car({}),
  car({ id: THEIRS, name: 'Voiture B', driver: 'contact', costPerKm: 60 }),
]

const work: HabitDto = {
  id: WORK,
  name: 'Travail',
  driver: 'contact',
  carId: THEIRS,
  km: 30,
  timesPerMonth: 20,
  tollCents: null,
}

const share = (over: Partial<FuelShareDto>): FuelShareDto => ({
  id: OWN,
  contactId: '00000000-0000-4000-8000-0000000000e1',
  contactName: 'Alex',
  mode: 'own_car',
  contactBps: null,
  startsOn: '2026-09-01',
  odometerCheck: false,
  categoryIds: [],
  cars,
  habits: [],
  lastPot: null,
  ...over,
})

const ownCar = share({})
const perKm = share({
  id: KM,
  contactName: 'Sam',
  mode: 'per_km',
  habits: [work],
})

const fill = (carId: string, amountCents: number) => ({
  transactionId: '00000000-0000-4000-8000-0000000000f1',
  bookingDate: '2026-11-03',
  amountCents,
  carId,
  picked: true,
})

/** November so far: 60 € in mine, 40 € in theirs; they owe their car's 40 €. */
const november: FuelMonthDto = {
  month: '2026-11',
  written: false,
  mode: 'own_car',
  potCents: 10000,
  contactCents: 4000,
  fills: [fill(MINE, 6000), fill(THEIRS, 4000)],
  trips: [],
  perKm: null,
}
const october: FuelMonthDto = { ...november, month: '2026-10', written: true }

const kmMonth: FuelMonthDto = {
  ...november,
  mode: 'per_km',
  contactCents: 5500,
  perKm: {
    ownerKm: 500,
    contactKm: 600,
    undeclaredKm: 40,
    extras: [
      {
        id: '00000000-0000-4000-8000-0000000000d1',
        habitId: WORK,
        carId: null,
      },
    ],
    away: [],
  },
}

function routes(shares: FuelShareDto[] = [ownCar, perKm]) {
  return {
    'GET /api/fuel/shares': { shares },
    [`GET /api/fuel/shares/${OWN}/months`]: { months: [november, october] },
    [`GET /api/fuel/shares/${KM}/months`]: { months: [kmMonth] },
    [`POST /api/fuel/shares/${OWN}/trips`]: {
      months: [{ ...november, contactCents: 3640 }, october],
    },
    [`POST /api/fuel/shares/${KM}/extras`]: {
      months: [{ ...kmMonth, contactCents: 5800 }],
    },
    [`POST /api/fuel/shares/${KM}/away`]: { months: [kmMonth] },
  }
}

const TRIP = {
  contact: 'alex',
  kind: 'other_car',
  car: 'voiture b',
  km: 60,
  date: '2026-11-08',
}

describe('fuel_month', () => {
  it('reads this and last month of each share', async () => {
    const { call, writes } = await connect(routes())
    const { text, isError } = await call('fuel_month')
    expect(isError, text).toBe(false)
    expect(text).toContain('Essence avec « Alex » · Chacun sa voiture')
    expect(text).toContain('novembre 2026 — en cours')
    expect(text).toContain('octobre 2026 — partagé')
    expect(text).toContain(
      '- Cagnotte : 100,00 € (2 pleins : « Voiture A » 60,00 €, « Voiture B » 40,00 €)',
    )
    expect(text).toContain('« Alex » me doit 40,00 € · ma part 60,00 €')
    expect(text).toContain('Essence avec « Sam » · Au km')
    expect(text).toContain(
      'Trajets habituels : « Travail » 30 km × 20 (« Sam »)',
    )
    expect(text).toContain(
      '- Km : moi 500, « Sam » 600 (dont 40 km au compteur',
    )
    expect(text).toContain('- + trajet « Travail »')
    expect(writes()).toHaveLength(0)
  })

  it('reads one share by name, and says when there is none', async () => {
    const one = await (
      await connect(routes())
    ).call('fuel_month', {
      contact: 'sam',
    })
    expect(one.text).not.toContain('Alex')
    const none = await (await connect(routes([]))).call('fuel_month')
    expect(none.isError).toBe(true)
    expect(none.text).toContain('Réglages › Voitures')
  })
})

describe('note_fuel_trip', () => {
  it('previews a trip in the other car with the parts before and after', async () => {
    const { call, writes } = await connect(routes())
    const { text, isError } = await call('note_fuel_trip', TRIP)
    expect(isError, text).toBe(false)
    expect(text).toContain('APERÇU')
    expect(text).toContain(
      'J’ai pris l’autre voiture : « Voiture B » le 08/11/2026, 60 km, prise par moi · 3,60 €',
    )
    expect(text).toContain('Avant (novembre 2026) : « Alex » me doit 40,00 €')
    // Their car's 40 € less my 3,60 € trip in it.
    expect(text).toContain('Après : « Alex » me doit 36,40 € · ma part 63,60 €')
    expect(writes()).toHaveLength(0)
  })

  it('writes only with the id of its preview (#834)', async () => {
    const done = await expectPreviewGate(
      await connect(routes()),
      'note_fuel_trip',
      TRIP,
      { ...TRIP, km: 61 },
    )
    expect(done.text).toContain('Maintenant : « Alex » me doit 36,40 €')
  })

  it('sends the route the mode takes', async () => {
    const { call, writes } = await connect(routes())
    await call('note_fuel_trip', { ...TRIP, confirm: true })
    await call('note_fuel_trip', {
      contact: 'sam',
      kind: 'extra',
      trip: 'travail',
      car: 'voiture a',
      confirm: true,
    })
    const extra = await call('note_fuel_trip', {
      contact: 'sam',
      kind: 'extra',
      trip: 'travail',
    })
    expect(extra.text).toContain('Après : Capi recalcule')
    await call('note_fuel_trip', {
      contact: 'sam',
      kind: 'away',
      who: 'me',
      confirm: true,
    })
    expect(writes().map((w) => [w.url.pathname, w.body])).toEqual([
      [
        `/api/fuel/shares/${OWN}/trips`,
        { carId: THEIRS, tripOn: '2026-11-08', km: 60 },
      ],
      [
        `/api/fuel/shares/${KM}/extras`,
        { habitId: WORK, month: '2026-11', carId: MINE },
      ],
      [`/api/fuel/shares/${KM}/away`, { month: '2026-11', driver: 'me' }],
    ])
  })

  it('refuses a kind the mode does not take, a future day or a month shared out', async () => {
    const { call, writes } = await connect(routes())
    const wrong = await call('note_fuel_trip', {
      contact: 'alex',
      kind: 'away',
      who: 'me',
    })
    expect(wrong.isError).toBe(true)
    expect(wrong.text).toContain('« Au km »')
    const ahead = await call('note_fuel_trip', { ...TRIP, date: '2026-11-20' })
    expect(ahead.text).toContain('dans le futur')
    const closed = await call('note_fuel_trip', { ...TRIP, date: '2026-10-08' })
    expect(closed.isError).toBe(true)
    expect(closed.text).toContain('octobre 2026 est déjà partagé')
    const who = await call('note_fuel_trip', {
      kind: 'other_car',
      car: 'b',
      km: 5,
    })
    expect(who.text).toContain('Avec qui ?')
    expect(writes()).toHaveLength(0)
  })

  it('says « déjà partagé » when the month was shared out meanwhile (409)', async () => {
    const { call } = await connect({
      ...routes(),
      [`POST /api/fuel/shares/${OWN}/trips`]: jsonError(409, {
        message: 'That month is already shared out',
      }),
    })
    const { text, isError } = await call('note_fuel_trip', {
      ...TRIP,
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toContain('novembre 2026 est déjà partagé')
  })

  it('finds « Sans voiture » already noted', async () => {
    const away = {
      ...kmMonth,
      perKm: {
        ...kmMonth.perKm!,
        away: [{ id: WORK, driver: 'contact' as const }],
      },
    }
    const { call, writes } = await connect({
      ...routes(),
      [`GET /api/fuel/shares/${KM}/months`]: { months: [away] },
    })
    const { text } = await call('note_fuel_trip', {
      contact: 'sam',
      kind: 'away',
      who: 'contact',
      confirm: true,
    })
    expect(text).toContain('Rien à modifier')
    expect(writes()).toHaveLength(0)
  })
})
