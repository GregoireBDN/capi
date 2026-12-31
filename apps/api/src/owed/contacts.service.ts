import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common'
import { and, eq, isNull, ne } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  categorySharesTable,
  contactsTable,
  receivablesTable,
  recurringItemsTable,
} from '#/database/schema'
import type {
  ContactDto,
  ContactRefDto,
  CreateContactDto,
  UpdateContactDto,
} from './dto/owed.dto'
import type { ContactLinkInfoDto } from './linked/linked.dto'
import { LinkedService } from './linked/linked.service'
import { byContactName, contactName, contactNamed } from './contact-names'
import {
  type Executor,
  receivableRows,
  requireContact,
  OwedStore,
} from './owed-store'
import { leftCents } from '#/common/receivable-state.rules'
import { isUniqueViolation } from '#/common/unique-violation'
import { photoDates } from './contact-photos.service'

/** What a contact shows beside its own row. */
export interface ContactExtras {
  links: Map<string, ContactLinkInfoDto>
  photos: Map<string, Date>
}

/**
 * The people the owner shares expenses with (#359): listed with what is
 * open both ways, created on the fly from a name, renamed, archived, and
 * deleted only when never used. Part of « Argent dû », built by
 * `OwedService` (#814).
 */
@Injectable()
export class ContactsService extends OwedStore {
  constructor(database: DatabaseService, linked: LinkedService) {
    super(database, linked)
  }

  async listContacts(includeArchived = false): Promise<ContactDto[]> {
    const rows = await this.db
      .select()
      .from(contactsTable)
      .where(includeArchived ? undefined : isNull(contactsTable.archivedAt))
    const balances = await this.balances(this.db)
    const extras = await this.extrasOf(this.db)
    return byContactName(rows).map((row) =>
      this.toContact(row, balances, extras),
    )
  }

  /** One contact, with what is open both ways. */
  async getContact(id: string): Promise<ContactDto> {
    const row = await requireContact(this.db, id)
    return this.toContact(
      row,
      await this.balances(this.db),
      await this.extrasOf(this.db),
    )
  }

  async createContact(dto: CreateContactDto): Promise<ContactDto> {
    return nameTakenAs409(() =>
      this.db.transaction(async (tx) => {
        await this.assertNameFree(tx, dto.name)
        const [row] = await tx
          .insert(contactsTable)
          .values({
            ...contactName(dto.name),
            matchLabels: cleanLabels(dto.matchLabels ?? []),
            repaymentDay: dto.repaymentDay ?? null,
          })
          .returning()
        return this.toContact(row, new Map())
      }),
    )
  }

  async updateContact(id: string, dto: UpdateContactDto): Promise<ContactDto> {
    return nameTakenAs409(() =>
      this.write(async (tx) => {
        const current = await requireContact(tx, id)
        const set: Partial<typeof contactsTable.$inferInsert> = {}
        if (dto.name !== undefined && dto.name !== current.name) {
          await this.assertNameFree(tx, dto.name, id)
          Object.assign(set, contactName(dto.name))
        }
        if (dto.matchLabels !== undefined) {
          set.matchLabels = cleanLabels(dto.matchLabels)
        }
        if (dto.repaymentDay !== undefined) set.repaymentDay = dto.repaymentDay
        if (dto.alwaysPayAhead !== undefined) {
          set.alwaysPayAhead = dto.alwaysPayAhead
        }
        if (dto.usualShareBps !== undefined) {
          await assertUsualFits(tx, id, dto.usualShareBps)
          set.usualShareBps = dto.usualShareBps
        }
        if (dto.archived !== undefined) {
          set.archivedAt = dto.archived
            ? (current.archivedAt ?? new Date())
            : null
        }
        const [row] =
          Object.keys(set).length === 0
            ? [current]
            : await tx
                .update(contactsTable)
                .set(set)
                .where(eq(contactsTable.id, id))
                .returning()
        return this.toContact(
          row,
          await this.balances(tx),
          await this.extrasOf(tx),
        )
      }),
    )
  }

  /** Deletes a contact never used; one with history is archived instead. */
  async deleteContact(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await requireContact(tx, id)
      const [used] = await tx
        .select({ id: receivablesTable.id })
        .from(receivablesTable)
        .where(eq(receivablesTable.contactId, id))
        .limit(1)
      const [shared] = await tx
        .select({ id: recurringItemsTable.id })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.shareContactId, id))
        .limit(1)
      const [category] = await tx
        .select({ id: categorySharesTable.id })
        .from(categorySharesTable)
        .where(eq(categorySharesTable.contactId, id))
        .limit(1)
      if (used || shared || category) {
        throw new ConflictException(
          'This contact has a history: archive it instead',
        )
      }
      await tx.delete(contactsTable).where(eq(contactsTable.id, id))
    })
  }

  /** Open totals per contact, both directions. */
  private async balances(
    executor: Executor,
  ): Promise<Map<string, { owedToMe: number; iOwe: number }>> {
    const rows = await receivableRows(executor)
    const result = new Map<string, { owedToMe: number; iOwe: number }>()
    for (const row of rows) {
      const entry = result.get(row.contactId) ?? { owedToMe: 0, iOwe: 0 }
      if (row.direction === 'owed_to_me') entry.owedToMe += leftCents(row)
      else entry.iOwe += leftCents(row)
      result.set(row.contactId, entry)
    }
    return result
  }

  /** Their links to Capi users (#561) and when their photo changed (#1227). */
  async extrasOf(executor: Executor): Promise<ContactExtras> {
    return {
      links: await this.linked.linksOf(executor),
      photos: await photoDates(executor),
    }
  }

  toContact(
    row: typeof contactsTable.$inferSelect,
    balances: Map<string, { owedToMe: number; iOwe: number }>,
    { links, photos }: Partial<ContactExtras> = {},
  ): ContactDto {
    const balance = balances.get(row.id)
    return {
      id: row.id,
      name: row.name,
      matchLabels: row.matchLabels,
      repaymentDay: row.repaymentDay,
      archivedAt: row.archivedAt,
      owedToMeCents: balance?.owedToMe ?? 0,
      iOweCents: balance?.iOwe ?? 0,
      alwaysPayAhead: row.alwaysPayAhead,
      usualShareBps: row.usualShareBps,
      link: links?.get(row.id) ?? null,
      photoAt: photos?.get(row.id) ?? null,
    }
  }

  /** A contact by id, or by name (an existing one, case ignored, else new). */
  async resolveContact(
    executor: Executor,
    ref: ContactRefDto,
  ): Promise<string> {
    if (ref.contactId !== undefined) {
      await requireContact(executor, ref.contactId)
      return ref.contactId
    }
    const name = ref.contactName?.trim()
    if (!name) throw new BadRequestException('contactId or contactName')
    const [existing] = await executor
      .select({ id: contactsTable.id })
      .from(contactsTable)
      .where(contactNamed(name))
      .limit(1)
    if (existing) return existing.id
    const [created] = await executor
      .insert(contactsTable)
      .values(contactName(name))
      .onConflictDoNothing()
      .returning({ id: contactsTable.id })
    if (created) return created.id
    const [raced] = await executor
      .select({ id: contactsTable.id })
      .from(contactsTable)
      .where(contactNamed(name))
    return raced.id
  }

  private async assertNameFree(
    executor: Executor,
    name: string,
    except?: string,
  ) {
    const [taken] = await executor
      .select({ id: contactsTable.id })
      .from(contactsTable)
      .where(
        and(
          contactNamed(name),
          except === undefined ? undefined : ne(contactsTable.id, except),
        ),
      )
      .limit(1)
    if (taken) throw new ConflictException(NAME_TAKEN)
  }
}

/**
 * A new usual part (#1879) still fits every shared category that follows
 * it, with the parts of the others.
 */
async function assertUsualFits(
  executor: Executor,
  contactId: string,
  usualBps: number,
): Promise<void> {
  const s = categorySharesTable
  const rows = await executor
    .select({
      categoryId: s.categoryId,
      contactId: s.contactId,
      bps: s.bps,
      usualBps: contactsTable.usualShareBps,
    })
    .from(s)
    .innerJoin(contactsTable, eq(contactsTable.id, s.contactId))
  const total = new Map<string, number>()
  for (const row of rows) {
    const usual = row.contactId === contactId ? usualBps : row.usualBps
    total.set(
      row.categoryId,
      (total.get(row.categoryId) ?? 0) + (row.bps ?? usual),
    )
  }
  if ([...total.values()].some((bps) => bps > 10_000)) {
    throw new BadRequestException('The parts of a shared category exceed it')
  }
}

const NAME_TAKEN = 'A contact already has this name'

/**
 * Two requests with one name at the same moment both pass `assertNameFree`;
 * the unique key `contacts_name_unique` then refuses the second one, which
 * answers the same 409 instead of a 500 (#1748).
 */
async function nameTakenAs409<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (error) {
    if (isUniqueViolation(error, 'contacts_name_unique'))
      throw new ConflictException(NAME_TAKEN)
    throw error
  }
}

/** Trimmed, non-empty, unique (case ignored) bank words. */
function cleanLabels(labels: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const label of labels) {
    const trimmed = label.trim().replace(/\s+/g, ' ')
    const key = trimmed.toLowerCase()
    if (!trimmed || seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}
