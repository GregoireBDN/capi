import { Injectable, NotFoundException } from '@nestjs/common'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { parisMonth } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { appSettingsTable, envelopesTable } from '#/database/schema'
import { EnvelopesService } from '#/envelopes'
import { SavingsService } from '#/savings'
import type {
  ReservesDto,
  ReservesHistoryMonthDto,
  ReservesMonthDto,
} from './dto/reserves.dto'
import {
  dueShare,
  orderReserves,
  planMonthly,
  type ReserveFill,
  savingStreak,
  waterfall,
} from './reserves-math'

/** `app_settings` key of the order (array of envelope ids). */
export const RESERVES_ORDER_KEY = 'reserves.order'
/** `app_settings` key of the cushion (an envelope id). */
export const RESERVES_CUSHION_KEY = 'reserves.cushion'
/** `app_settings` key of the reserves' own shares ({ envelopeId: cents }). */
export const RESERVES_ALLOCATION_KEY = 'reserves.allocation'
/** Months of history shown (« Historique »), the current one included. */
const HISTORY_MONTHS = 12
/** The average whose savings rate is shown, in full months. */
const RATE_WINDOW = 6

/**
 * Réserves (#996): the savings plan. The monthly amount (the savings target,
 * else the average) fills the active envelopes in the owner's order, the
 * cushion first by default. A plan only: it reads envelopes and settings and
 * writes settings, never money (envelopes are never transactions).
 */
@Injectable()
export class ReservesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly envelopes: EnvelopesService,
    private readonly savings: SavingsService,
  ) {}

  private get db() {
    return this.database.db
  }

  async plan(now = new Date()): Promise<ReservesDto> {
    const currentMonth = parisMonth(now)
    const [envelopes, overview, averages, order, cushion, allocation] =
      await Promise.all([
        this.envelopes.list({}, { now }),
        this.savings.overview(HISTORY_MONTHS, { now }),
        this.savings.projectionAverages(now),
        this.readSetting(RESERVES_ORDER_KEY),
        this.readSetting(RESERVES_CUSHION_KEY),
        this.readSetting(RESERVES_ALLOCATION_KEY),
      ])
    const target = overview.monthlyTargetCents
    const shares = sharesOf(allocation)
    const savedOrder = Array.isArray(order)
      ? order.filter((id): id is string => typeof id === 'string')
      : []
    const cushionId =
      typeof cushion === 'string' && envelopes.some((e) => e.id === cushion)
        ? cushion
        : null
    // The cushion comes first until the owner orders the reserves himself.
    const firstOrder =
      savedOrder.length === 0 && cushionId ? [cushionId] : savedOrder
    const ordered = withShares(
      orderReserves(envelopes, firstOrder),
      shares,
      currentMonth,
    )

    const history = overview.months.map((m) => ({
      month: m.month,
      savedCents: m.netCents,
      movedCents: m.movedCents,
      complete: m.complete,
    }))
    const lastComplete = overview.months.filter((m) => m.complete).at(-1)
    const lastMoved = lastComplete
      ? { month: lastComplete.month, movedCents: lastComplete.movedCents }
      : null
    const averageSavings = averages.netExcludingOneOffsCents
    const monthly = planMonthly(
      target,
      lastMoved?.movedCents ?? null,
      averageSavings,
    )
    const monthlyCents = monthly.cents
    const fills = waterfall(ordered, monthlyCents, currentMonth)

    return {
      currentMonth,
      monthlyCents,
      averageSavingsRate:
        overview.averages.find((a) => a.months === RATE_WINDOW)?.savingsRate ??
        null,
      allocatedCents: ordered.reduce(
        (sum, r) => sum + (r.monthlyCents ?? 0),
        0,
      ),
      thisMonth: thisMonthOf(history, overview),
      streak: savingStreak(
        history.map((m) => ({ ...m, savedCents: m.movedCents })),
        monthlyCents,
      ),
      history,
      monthlyIsTarget: target !== null,
      monthlySource: monthly.source,
      lastMoved,
      averageSavingsCents: averageSavings,
      averageExpenseCents:
        averages.expenseCents === null ? null : -averages.expenseCents,
      cushionEnvelopeId: cushionId,
      reserves: ordered.map((envelope, index) =>
        reserveOf(envelope, index, fills[index]),
      ),
    }
  }

  /** Saves the order; every id must be one of the user's active envelopes. */
  async setOrder(envelopeIds: string[]): Promise<ReservesDto> {
    const unique = [...new Set(envelopeIds)]
    await this.assertActive(unique)
    await this.writeSetting(RESERVES_ORDER_KEY, unique)
    return this.plan()
  }

  /** Names the cushion envelope, or none with null. */
  async setCushion(envelopeId: string | null): Promise<ReservesDto> {
    if (envelopeId === null) {
      await this.db
        .delete(appSettingsTable)
        .where(eq(appSettingsTable.key, RESERVES_CUSHION_KEY))
    } else {
      await this.assertActive([envelopeId])
      await this.writeSetting(RESERVES_CUSHION_KEY, envelopeId)
      // Named the cushion, it is filled first: ahead of a saved order.
      const order = await this.readSetting(RESERVES_ORDER_KEY)
      if (Array.isArray(order) && order.length > 0) {
        await this.writeSetting(RESERVES_ORDER_KEY, [
          envelopeId,
          ...order.filter((id) => id !== envelopeId),
        ])
      }
    }
    return this.plan()
  }

  /** Gives a reserve its own share of each month, or takes it away. */
  async setAllocation(
    envelopeId: string,
    monthlyCents: number | null,
  ): Promise<ReservesDto> {
    await this.assertActive([envelopeId])
    const shares = sharesOf(await this.readSetting(RESERVES_ALLOCATION_KEY))
    if (monthlyCents === null || monthlyCents === 0) shares.delete(envelopeId)
    else shares.set(envelopeId, monthlyCents)
    await this.writeSetting(RESERVES_ALLOCATION_KEY, Object.fromEntries(shares))
    return this.plan()
  }

  /** 404 for an id that is not one of the user's active envelopes. */
  private async assertActive(ids: string[]) {
    if (ids.length === 0) return
    const found = await this.db
      .select({ id: envelopesTable.id })
      .from(envelopesTable)
      .where(
        and(inArray(envelopesTable.id, ids), isNull(envelopesTable.archivedAt)),
      )
    if (found.length !== ids.length) {
      throw new NotFoundException('Enveloppe introuvable.')
    }
  }

  private async readSetting(key: string): Promise<unknown> {
    const [row] = await this.db
      .select({ value: appSettingsTable.value })
      .from(appSettingsTable)
      .where(eq(appSettingsTable.key, key))
    return row?.value ?? null
  }

  private async writeSetting(key: string, value: unknown) {
    await this.db
      .insert(appSettingsTable)
      .values({ key, value })
      .onConflictDoUpdate({
        target: [appSettingsTable.userId, appSettingsTable.key],
        set: { value, updatedAt: new Date() },
      })
  }
}

type Envelope = Awaited<ReturnType<EnvelopesService['list']>>[number]
type Shared = Envelope & {
  ownShare: number | null
  monthlyCents: number | null
}

/**
 * Each reserve's share: the owner's own, else (#1075) the pace a dated
 * reserve needs to be full by its due month.
 */
function withShares(
  envelopes: readonly Envelope[],
  shares: ReadonlyMap<string, number>,
  currentMonth: string,
): Shared[] {
  return envelopes.map((envelope) => {
    const own = shares.get(envelope.id) ?? null
    const auto =
      own === null
        ? dueShare(
            envelope.targetCents === null
              ? null
              : envelope.targetCents - envelope.totalCents,
            envelope.dueDate,
            currentMonth,
          )
        : null
    return { ...envelope, ownShare: own, monthlyCents: own ?? auto }
  })
}

function reserveOf(envelope: Shared, index: number, fill: ReserveFill) {
  return {
    envelopeId: envelope.id,
    name: envelope.name,
    icon: envelope.icon,
    color: envelope.color,
    rank: index + 1,
    totalCents: envelope.totalCents,
    monthlyCents: envelope.monthlyCents,
    shareIsOwn: envelope.ownShare !== null,
    plannedCents: fill.firstMonthCents,
    targetCents: envelope.targetCents,
    dueDate: envelope.dueDate,
    remainingCents: fill.remainingCents,
    monthsToFull: fill.monthsToFull,
    fullMonth: fill.fullMonth,
    late: isLate(envelope.dueDate, fill),
  }
}

/** The saved shares, positive whole cents only (anything else dropped). */
function sharesOf(value: unknown): Map<string, number> {
  const shares = new Map<string, number>()
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return shares
  }
  for (const [id, cents] of Object.entries(value)) {
    if (typeof cents === 'number' && Number.isSafeInteger(cents) && cents > 0) {
      shares.set(id, cents)
    }
  }
  return shares
}

/**
 * The last complete month: a partial one (statements come by hand) would
 * read as a failure on its first days. The period month when none is.
 */
function thisMonthOf(
  history: ReservesHistoryMonthDto[],
  overview: Awaited<ReturnType<SavingsService['overview']>>,
): ReservesMonthDto {
  const last = history.filter((m) => m.complete).at(-1)
  if (last) {
    return {
      month: last.month,
      savedCents: last.savedCents,
      status: 'complete',
      throughDay: null,
    }
  }
  return {
    month: overview.period.month,
    savedCents: overview.current.netCents,
    status: overview.period.status,
    throughDay: overview.period.throughDay,
  }
}

/** Full after its due month, or never full, while something is missing. */
function isLate(dueDate: string | null, fill: ReserveFill): boolean {
  const dueMonth = dueDate?.slice(0, 7) ?? null
  return (
    dueMonth !== null &&
    fill.remainingCents !== 0 &&
    (fill.fullMonth === null || fill.fullMonth > dueMonth)
  )
}
