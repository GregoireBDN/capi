import { BadRequestException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { accountsTable } from '#/database/schema'
import type { AccountType } from '#/database/schema/domain-enums'
import { parisToday } from '#/common/calendar'
import type {
  InvestedBasePreviewDto,
  InvestedFiguresDto,
  SetInvestedBaseDto,
  SnapshotDto,
} from './dto/snapshot.dto'
import {
  computePerformance,
  type InvestedBase,
  investedBaseOf,
  investedOn,
  type LinkedFlow,
  takesInvestedBase,
} from './performance'
import {
  type AccountFinder,
  assertNotFuture,
  type Executor,
  linkedFlows,
  snapshotsOf,
  type StoreAccount,
  writableAccount,
} from './snapshot-store'

/**
 * An account's invested base (#360): the amount invested by a day, which
 * wins over what was typed and linked before it. Preview, set and clear.
 */
export class InvestedBases {
  constructor(
    private readonly database: DatabaseService,
    private readonly accounts: AccountFinder,
  ) {}

  private get db() {
    return this.database.db
  }

  /**
   * What an account's invested amount, gain and rate are now and would be
   * with `dto` as its invested base (#360). Saves nothing.
   */
  async preview(
    accountId: string,
    dto: SetInvestedBaseDto,
    now: Date = new Date(),
  ): Promise<InvestedBasePreviewDto> {
    const today = parisToday(now)
    assertNotFuture([dto.on], now)
    const account = await this.baseAccount(accountId, this.db)
    const [snapshots, flows] = await Promise.all([
      snapshotsOf(this.db, accountId),
      linkedFlows(this.db, [account]),
    ])
    const accountFlows = flows.get(accountId) ?? []
    return {
      current: investedFigures(
        account.type,
        { snapshots, flows: accountFlows, base: investedBaseOf(account) },
        today,
      ),
      next: investedFigures(
        account.type,
        {
          snapshots,
          flows: accountFlows,
          base: { cents: dto.amountCents, on: dto.on },
        },
        today,
      ),
    }
  }

  /**
   * Sets an account's invested base (#360): it wins from its day, the
   * contributions typed on its values staying as typed.
   */
  async set(
    accountId: string,
    dto: SetInvestedBaseDto,
    now: Date = new Date(),
  ): Promise<InvestedFiguresDto> {
    assertNotFuture([dto.on], now)
    return this.write(accountId, { cents: dto.amountCents, on: dto.on }, now)
  }

  /** Removes the invested base: what was typed and linked counts again. */
  clear(
    accountId: string,
    now: Date = new Date(),
  ): Promise<InvestedFiguresDto> {
    return this.write(accountId, null, now)
  }

  private async write(
    accountId: string,
    base: InvestedBase | null,
    now: Date,
  ): Promise<InvestedFiguresDto> {
    const today = parisToday(now)
    return this.db.transaction(async (tx) => {
      const account = await this.baseAccount(accountId, tx)
      await tx
        .update(accountsTable)
        .set({
          investedBaseCents: base?.cents ?? null,
          investedBaseOn: base?.on ?? null,
          updatedAt: now,
        })
        .where(eq(accountsTable.id, accountId))
      const flows = (await linkedFlows(tx, [account])).get(accountId) ?? []
      const snapshots = await snapshotsOf(tx, accountId)
      return investedFigures(account.type, { snapshots, flows, base }, today)
    })
  }

  /**
   * A writable account that takes an invested base: a PEA, a life insurance
   * or employee savings. A crypto account's cost follows its coins (#373).
   */
  private async baseAccount(
    accountId: string,
    executor: Executor,
  ): Promise<StoreAccount> {
    const account = await writableAccount(this.accounts, accountId, executor)
    if (!takesInvestedBase(account)) {
      throw new BadRequestException(
        'Only a PEA, a compte-titres, a life insurance or employee savings take an invested base',
      )
    }
    return account
  }
}

/** The invested figures of an account with `base`. */
function investedFigures(
  type: AccountType,
  {
    snapshots,
    flows,
    base,
  }: {
    snapshots: readonly SnapshotDto[]
    flows: readonly LinkedFlow[]
    base: InvestedBase | null
  },
  today: string,
): InvestedFiguresDto {
  const typed = snapshots.filter((snapshot) => snapshot.source === 'typed')
  const figures = computePerformance(
    snapshots,
    type,
    today,
    investedOn(typed, base, flows),
    flows,
    base,
  )
  return {
    investedBase: base && { amountCents: base.cents, on: base.on },
    valueCents: figures.valueCents,
    valueDate: figures.valueDate,
    contributionsCents: figures.contributionsCents,
    contributionsSource: figures.contributionsSource,
    gainCents: figures.gainCents,
    returnRate: figures.returnRate,
    linkedTransfersCount: figures.linkedTransfersCount,
    unknownCostCount: figures.unknownCostCount,
  }
}
