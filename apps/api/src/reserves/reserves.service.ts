import { Injectable, NotFoundException } from '@nestjs/common'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { parisMonth } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { appSettingsTable, envelopesTable } from '#/database/schema'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { SavingsService } from '#/savings/savings.service'
import type { ReservesDto } from './dto/reserves.dto'
import { orderReserves, waterfall } from './reserves-math'

/** `app_settings` key of the order (array of envelope ids). */
export const RESERVES_ORDER_KEY = 'reserves.order'
/** `app_settings` key of the cushion (an envelope id). */
export const RESERVES_CUSHION_KEY = 'reserves.cushion'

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
    const [envelopes, target, averages, order, cushion] = await Promise.all([
      this.envelopes.list({}, { now }),
      this.savings.readTarget(),
      this.savings.projectionAverages(now),
      this.readSetting(RESERVES_ORDER_KEY),
      this.readSetting(RESERVES_CUSHION_KEY),
    ])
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
    const ordered = orderReserves(envelopes, firstOrder)

    const averageSavings = averages.netExcludingOneOffsCents
    const monthlyCents = target ?? averageSavings
    const fills = waterfall(ordered, monthlyCents, currentMonth)

    return {
      currentMonth,
      monthlyCents,
      monthlyIsTarget: target !== null,
      averageSavingsCents: averageSavings,
      averageExpenseCents:
        averages.expenseCents === null ? null : -averages.expenseCents,
      cushionEnvelopeId: cushionId,
      reserves: ordered.map((envelope, index) => {
        const fill = fills[index]
        const dueMonth = envelope.dueDate?.slice(0, 7) ?? null
        return {
          envelopeId: envelope.id,
          name: envelope.name,
          icon: envelope.icon,
          color: envelope.color,
          rank: index + 1,
          totalCents: envelope.totalCents,
          targetCents: envelope.targetCents,
          dueDate: envelope.dueDate,
          remainingCents: fill.remainingCents,
          monthsToFull: fill.monthsToFull,
          fullMonth: fill.fullMonth,
          late:
            dueMonth !== null &&
            fill.remainingCents !== 0 &&
            (fill.fullMonth === null || fill.fullMonth > dueMonth),
        }
      }),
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
