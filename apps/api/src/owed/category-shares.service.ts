import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  categoriesTable,
  categorySharesTable,
  contactsTable,
  fuelShareCategoriesTable,
} from '#/database/schema'
import { applyCategoryShares } from './category-shares'
import { ContactsService } from './contacts.service'
import type {
  CategoryPartInputDto,
  ShareCategoryDto,
  SharedCategoryDto,
} from './dto/category-shares.dto'
import { LinkedService } from './linked/linked.service'
import { type Executor, type Tx, writeOwed } from './owed-store'

/** The whole of an expense, in basis points. */
const WHOLE_BPS = 10_000

/** A part asked for, its person known. */
interface WantedPart {
  contactId: string
  /** Null: their usual one. */
  bps: number | null
}

/**
 * The categories shared with the people around the owner (#1879), set once
 * outside the budget: « 60-40 sur toutes les courses ». What it does to the
 * expenses is `applyCategoryShares`.
 */
@Injectable()
export class CategorySharesService {
  private readonly contacts: ContactsService

  constructor(
    private readonly database: DatabaseService,
    private readonly linked: LinkedService,
  ) {
    this.contacts = new ContactsService(database, linked)
  }

  /** The shared categories by name, each with its people, oldest first. */
  async list(
    executor: Executor = this.database.db,
    categoryId?: string,
  ): Promise<SharedCategoryDto[]> {
    const s = categorySharesTable
    const rows = await executor
      .select({
        category: {
          id: categoriesTable.id,
          name: categoriesTable.name,
          color: categoriesTable.color,
          icon: categoriesTable.icon,
        },
        contactId: s.contactId,
        contactName: contactsTable.name,
        bps: s.bps,
        usualBps: contactsTable.usualShareBps,
        from: s.startsOn,
      })
      .from(s)
      .innerJoin(categoriesTable, eq(categoriesTable.id, s.categoryId))
      .innerJoin(contactsTable, eq(contactsTable.id, s.contactId))
      .where(
        categoryId === undefined ? undefined : eq(s.categoryId, categoryId),
      )
      .orderBy(
        asc(categoriesTable.name),
        asc(s.createdAt),
        asc(contactsTable.name),
      )
    const shared = new Map<string, SharedCategoryDto>()
    for (const { category, usualBps, bps, ...part } of rows) {
      const entry = shared.get(category.id) ?? {
        category,
        parts: [],
        ownBps: WHOLE_BPS,
      }
      entry.parts.push({ ...part, bps: bps ?? usualBps, usual: bps === null })
      entry.ownBps -= bps ?? usualBps
      shared.set(category.id, entry)
    }
    return [...shared.values()]
  }

  /**
   * Sets who a category is shared with: the people listed are added or get
   * their new part (for the expenses to come), the others stop. The
   * expenses booked from the first month shared on get their shares at once.
   */
  async share(
    categoryId: string,
    dto: ShareCategoryDto,
    now: Date = new Date(),
  ): Promise<SharedCategoryDto[]> {
    await writeOwed(this.database, this.linked, async (tx) => {
      if (dto.parts.length > 0) await assertSharable(tx, categoryId)
      const wanted = await this.resolve(tx, dto.parts)
      await assertWithinWhole(tx, wanted)
      await writeParts(tx, categoryId, {
        wanted,
        from: dto.from ?? `${parisToday(now).slice(0, 7)}-01`,
        moved: dto.from !== undefined,
      })
      await applyCategoryShares(tx)
    })
    return this.list(undefined, categoryId)
  }

  private async resolve(
    tx: Tx,
    parts: readonly CategoryPartInputDto[],
  ): Promise<WantedPart[]> {
    const wanted: WantedPart[] = []
    for (const part of parts) {
      const contactId = await this.contacts.resolveContact(tx, part)
      if (wanted.some((other) => other.contactId === contactId)) {
        throw new BadRequestException('A person is listed twice')
      }
      wanted.push({ contactId, bps: part.bps ?? null })
    }
    return wanted
  }
}

/** Only an expense category is shared, and one that fills no fuel pot. */
async function assertSharable(tx: Tx, categoryId: string): Promise<void> {
  const [category] = await tx
    .select({ kind: categoriesTable.kind })
    .from(categoriesTable)
    .where(eq(categoriesTable.id, categoryId))
  if (!category) throw new NotFoundException('Category not found')
  if (category.kind !== 'expense') {
    throw new BadRequestException('Only an expense category is shared')
  }
  const [pot] = await tx
    .select({ id: fuelShareCategoriesTable.id })
    .from(fuelShareCategoriesTable)
    .where(eq(fuelShareCategoriesTable.categoryId, categoryId))
    .limit(1)
  if (pot) {
    throw new ConflictException('This category already fills a fuel pot')
  }
}

/** The parts, usual ones included, never exceed the whole (400). */
async function assertWithinWhole(
  tx: Tx,
  wanted: readonly WantedPart[],
): Promise<void> {
  if (wanted.length === 0) return
  const contacts = await tx
    .select({
      id: contactsTable.id,
      usualBps: contactsTable.usualShareBps,
      archivedAt: contactsTable.archivedAt,
    })
    .from(contactsTable)
    .where(
      inArray(
        contactsTable.id,
        wanted.map((part) => part.contactId),
      ),
    )
  if (contacts.some((contact) => contact.archivedAt !== null)) {
    throw new BadRequestException('An archived contact shares nothing new')
  }
  const usual = new Map(contacts.map((c) => [c.id, c.usualBps]))
  const total = wanted.reduce(
    (sum, part) => sum + (part.bps ?? usual.get(part.contactId)!),
    0,
  )
  if (total > WHOLE_BPS) {
    throw new BadRequestException('The parts exceed the whole')
  }
}

/** Adds, changes and removes the parts so that `wanted` is what is left. */
async function writeParts(
  tx: Tx,
  categoryId: string,
  {
    wanted,
    from,
    moved,
  }: { wanted: WantedPart[]; from: string; moved: boolean },
): Promise<void> {
  const s = categorySharesTable
  const existing = await tx
    .select({ id: s.id, contactId: s.contactId, bps: s.bps })
    .from(s)
    .where(eq(s.categoryId, categoryId))
    .for('update')
  const gone = existing.filter(
    (row) => !wanted.some((part) => part.contactId === row.contactId),
  )
  if (gone.length > 0) {
    await tx.delete(s).where(
      inArray(
        s.id,
        gone.map((row) => row.id),
      ),
    )
  }
  for (const { contactId, bps } of wanted) {
    if (existing.some((row) => row.contactId === contactId)) {
      await tx
        .update(s)
        .set({ bps, ...(moved ? { startsOn: from } : {}) })
        .where(and(eq(s.categoryId, categoryId), eq(s.contactId, contactId)))
    } else {
      await tx.insert(s).values({ categoryId, contactId, bps, startsOn: from })
    }
  }
}
