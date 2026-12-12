import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { contactLinksTable, contactsTable } from '#/database/schema'
import { contactName, contactNamed } from '../contact-names'
import type { Tx } from './linked-settled'
import type { AcceptLinkDto } from './linked.dto'
import { currentUser } from './linked-sync'

/**
 * Answering a request to link (#561): the request addressed to the user,
 * and the contact they name for the one who asked. Names are never logged.
 */

/** A request addressed to the user, locked; 404 otherwise. */
export async function requestFor(tx: Tx, linkId: string) {
  const me = await currentUser(tx)
  const [link] = await tx
    .select({
      id: contactLinksTable.id,
      fromUserId: contactLinksTable.fromUserId,
    })
    .from(contactLinksTable)
    .where(
      and(
        eq(contactLinksTable.id, linkId),
        isNull(contactLinksTable.toUserId),
        sql`${contactLinksTable.toEmail} = app_user_email()`,
        sql`${contactLinksTable.fromUserId} <> ${me}`,
      ),
    )
    .for('update')
  // The same answer for a request that never existed or is someone else's.
  if (!link) throw new NotFoundException('Link request not found')
  return link
}

/** The user's contact named in the answer: an existing one, or by name. */
async function acceptingContact(tx: Tx, dto: AcceptLinkDto): Promise<string> {
  if (dto.contactId !== undefined) {
    const [contact] = await tx
      .select({ id: contactsTable.id })
      .from(contactsTable)
      .where(eq(contactsTable.id, dto.contactId))
    if (!contact) {
      throw new BadRequestException('contactId does not match any contact')
    }
    return dto.contactId
  }
  const name = dto.contactName!.trim()
  if (name === '') throw new BadRequestException('contactName is empty')
  const [same] = await tx
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(contactNamed(name))
  if (same) return same.id
  const [created] = await tx
    .insert(contactsTable)
    .values(contactName(name))
    .returning({ id: contactsTable.id })
  return created.id
}

/** 409 when the contact is linked already, or the two users are. */
async function assertUnlinked(
  tx: Tx,
  contactId: string,
  users: { me: string; asker: string },
): Promise<void> {
  const [taken] = await tx
    .select({ id: contactLinksTable.id })
    .from(contactLinksTable)
    .where(
      or(
        eq(contactLinksTable.fromContactId, contactId),
        eq(contactLinksTable.toContactId, contactId),
      ),
    )
  if (taken) throw new ConflictException('This contact is already linked')
  const [pair] = await tx
    .select({ id: contactLinksTable.id })
    .from(contactLinksTable)
    .where(
      and(
        isNotNull(contactLinksTable.acceptedAt),
        or(
          and(
            eq(contactLinksTable.fromUserId, users.asker),
            eq(contactLinksTable.toUserId, users.me),
          ),
          and(
            eq(contactLinksTable.fromUserId, users.me),
            eq(contactLinksTable.toUserId, users.asker),
          ),
        ),
      ),
    )
  if (pair) throw new ConflictException('You are already linked')
}

/** Accepts a request addressed to the user, in `tx` (`LinkedService.accept`). */
export async function acceptIn(tx: Tx, dto: AcceptLinkDto): Promise<void> {
  const link = await requestFor(tx, dto.linkId)
  const me = await currentUser(tx)
  const contactId = await acceptingContact(tx, dto)
  await assertUnlinked(tx, contactId, { me, asker: link.fromUserId })
  await tx
    .update(contactLinksTable)
    .set({ toUserId: me, toContactId: contactId, acceptedAt: new Date() })
    .where(eq(contactLinksTable.id, link.id))
}
