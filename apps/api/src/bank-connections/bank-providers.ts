import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import type { BankConnector } from './bank-connector'

/** Injection token: the providers this server has a key for. */
export const BANK_PROVIDERS = Symbol('BANK_PROVIDERS')

export interface BankProvider {
  connector: BankConnector
  /** The email of the one user it may serve; null: every user (ADR 0014). */
  onlyFor: string | null
}

/** Which connector to use, by its id and for whom. */
@Injectable()
export class BankProviders {
  constructor(
    @Inject(BANK_PROVIDERS) private readonly providers: BankProvider[],
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  /** The connectors `userId` may give a consent through. */
  async openTo(userId: string): Promise<BankConnector[]> {
    if (this.providers.length === 0) return []
    const [user] = await this.database.db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    const email = user?.email.toLowerCase()
    return this.providers
      .filter(({ onlyFor }) => !onlyFor || onlyFor.toLowerCase() === email)
      .map(({ connector }) => connector)
  }

  /** The connector `userId` may use by its id, else a 404. */
  async openFor(userId: string, provider: string): Promise<BankConnector> {
    const open = await this.openTo(userId)
    const connector = open.find((c) => c.provider === provider)
    if (!connector) throw new NotFoundException('No such bank provider')
    return connector
  }

  /** A connector by its id, to end what it opened; undefined once removed. */
  find(provider: string): BankConnector | undefined {
    return this.providers.find((p) => p.connector.provider === provider)
      ?.connector
  }
}
