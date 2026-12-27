import { createHash, randomBytes } from 'node:crypto'
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, gt, lte } from 'drizzle-orm'
import { DAY_MS, HOUR_MS } from '#/common/durations'
import { env } from '#/config/env'
import {
  DatabaseService,
  type DatabaseTransaction,
} from '#/database/database.service'
import {
  bankConnectionAccountsTable,
  bankConnectionsTable,
} from '#/database/schema'
import type {
  BankConnectionDto,
  BankConnectionsDto,
  BankReturn,
  ConnectableBankDto,
  StartBankConsentDto,
} from './bank-connections.dto'
import type { BankConsent } from './bank-connector'
import { BankConsents } from './bank-consents'
import { BankProviders } from './bank-providers'
import { stateOf } from './consent-state'

/** Where the bank's page sends the user back: the web page of #1314. */
export const BANK_RETURN_PATH = '/import/bank'
const COUNTRY = 'FR'
/**
 * In front of the `state` of a consent asked from the phone app: the web
 * page then hands the bank's answer over to the app (the same mark as
 * `APP_STATE_MARK` of `@capi/shared/bank-connection`, which the API cannot
 * load at run time). No random state holds a dot.
 */
const APP_STATE_MARK = 'app.'
/** Time to sign in at the bank and come back. */
const REQUEST_TTL_MS = HOUR_MS
/** Asked for when the bank does not say how long it allows. */
const DEFAULT_CONSENT_DAYS = 90

type Connection = typeof bankConnectionsTable.$inferSelect

const connections = bankConnectionsTable
const accounts = bankConnectionAccountsTable

const hashOf = (state: string) =>
  createHash('sha256').update(state).digest('hex')

/** Bank consents: given, renewed, listed and ended (ADR 0014, #1312). */
@Injectable()
export class BankConnectionsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(BankProviders) private readonly providers: BankProviders,
    @Inject(BankConsents) private readonly consents: BankConsents,
  ) {}

  private get db() {
    return this.database.db
  }

  async list(userId: string, now = new Date()): Promise<BankConnectionsDto> {
    const open = await this.providers.openTo(userId)
    const rows = await this.db
      .select()
      .from(connections)
      .orderBy(asc(connections.createdAt), asc(connections.id))
    const opened = await this.db
      .select()
      .from(accounts)
      .orderBy(asc(accounts.createdAt), asc(accounts.id))
    return {
      available: open.length > 0,
      connections: rows.map((row) => ({
        id: row.id,
        provider: row.provider,
        bankName: row.bankName,
        bankCountry: row.bankCountry,
        state: stateOf(row, now),
        validUntil: row.validUntil?.toISOString() ?? null,
        accounts: opened
          .filter((account) => account.connectionId === row.id)
          .map(({ id, kind, currency, accountId, lastReadOn }) => ({
            id,
            kind,
            currency,
            accountId,
            lastReadOn,
          })),
      })),
    }
  }

  /** The banks the user may connect, whoever reaches them. */
  async banks(userId: string): Promise<ConnectableBankDto[]> {
    const open = await this.providers.openTo(userId)
    const lists = await Promise.all(
      open.map(async (connector) => {
        const banks = await this.consents.ask(connector, (c) =>
          c.listBanks(COUNTRY),
        )
        return banks.map((bank) => ({ provider: connector.provider, ...bank }))
      }),
    )
    return lists.flat()
  }

  /** A first consent: a pending connection, and the bank's page to open. */
  async start(
    userId: string,
    { returnTo, ...bank }: StartBankConsentDto,
    now = new Date(),
  ): Promise<{ url: string }> {
    const { url, request } = await this.askConsent(userId, bank, {
      now,
      returnTo,
    })
    // Those never answered are of no use to anyone.
    await this.db
      .delete(connections)
      .where(
        and(
          eq(connections.state, 'pending'),
          lte(connections.requestExpiresAt, now),
        ),
      )
    await this.db.insert(connections).values({ ...bank, ...request })
    return { url }
  }

  /** A new consent for a connection: the one it has stays until then. */
  async renew(
    userId: string,
    id: string,
    { now = new Date(), returnTo }: { now?: Date; returnTo?: BankReturn } = {},
  ): Promise<{ url: string }> {
    const connection = await this.findOne(id)
    const { url, request } = await this.askConsent(userId, connection, {
      now,
      returnTo,
    })
    await this.db.update(connections).set(request).where(eq(connections.id, id))
    return { url }
  }

  async read(
    userId: string,
    id: string,
    now = new Date(),
  ): Promise<BankConnectionDto> {
    const { connections: all } = await this.list(userId, now)
    const found = all.find((connection) => connection.id === id)
    if (!found) throw new NotFoundException('Bank connection not found')
    return found
  }

  /**
   * Saves the bank's answer, from the page it sent the user back to: the id
   * of the connection.
   */
  async finish(
    userId: string,
    { state, code }: { state: string; code: string },
    now = new Date(),
  ): Promise<string> {
    const { connector, consent, replaced, id } = await this.db.transaction(
      async (tx) => {
        const [connection] = await tx
          .select()
          .from(connections)
          .where(
            and(
              eq(connections.requestHash, hashOf(state)),
              gt(connections.requestExpiresAt, now),
            ),
          )
          .for('update')
        if (!connection) throw new NotFoundException('No such bank request')
        const connector = await this.providers.openFor(
          userId,
          connection.provider,
        )
        const consent = await this.consents.ask(connector, (c) =>
          c.finishConsent(code),
        )
        try {
          await saveConsent(tx, connection.id, consent)
        } catch (error) {
          // Not kept here: it must not stay open at the bank either.
          await this.consents.end([
            { provider: connector.provider, ref: consent.ref },
          ])
          throw error
        }
        return {
          connector,
          consent,
          replaced: connection.consentRef,
          id: connection.id,
        }
      },
    )
    if (replaced && replaced !== consent.ref) {
      await this.consents.end([{ provider: connector.provider, ref: replaced }])
    }
    return id
  }

  /**
   * Ends the consent and forgets the connection. What it brought stays. A
   * provider that does not answer keeps the connection (503): forgotten
   * here, the consent could no longer be ended.
   */
  async end(id: string, now = new Date()): Promise<{ consentEnded: boolean }> {
    const connection = await this.findOne(id)
    const consentEnded =
      stateOf(connection, now) !== 'active' ||
      (await this.consents.endOrRetry(
        connection.provider,
        connection.consentRef!,
      ))
    await this.db.delete(connections).where(eq(connections.id, id))
    return { consentEnded }
  }

  private async findOne(id: string): Promise<Connection> {
    const [connection] = await this.db
      .select()
      .from(connections)
      .where(eq(connections.id, id))
    if (!connection) throw new NotFoundException('Bank connection not found')
    return connection
  }

  private async askConsent(
    userId: string,
    wanted: Pick<Connection, 'provider' | 'bankName' | 'bankCountry'>,
    { now, returnTo = 'web' }: { now: Date; returnTo?: BankReturn },
  ) {
    const connector = await this.providers.openFor(userId, wanted.provider)
    const banks = await this.consents.ask(connector, (c) =>
      c.listBanks(wanted.bankCountry),
    )
    const bank = banks.find((b) => b.name === wanted.bankName)
    if (!bank) throw new ConflictException('The provider has no such bank')
    const state =
      (returnTo === 'app' ? APP_STATE_MARK : '') +
      randomBytes(32).toString('base64url')
    const days = bank.maxConsentDays ?? DEFAULT_CONSENT_DAYS
    const { url } = await this.consents.ask(connector, (c) =>
      c.startConsent({
        bank,
        validUntil: new Date(now.getTime() + days * DAY_MS),
        redirectUrl: new URL(BANK_RETURN_PATH, env.APP_URL).toString(),
        state,
      }),
    )
    return {
      url,
      request: {
        requestHash: hashOf(state),
        requestExpiresAt: new Date(now.getTime() + REQUEST_TTL_MS),
      },
    }
  }
}

/**
 * The consent on its connection. An account known from the last consent
 * keeps what it feeds; one no longer given goes, and feeds nothing.
 */
async function saveConsent(
  tx: DatabaseTransaction,
  id: string,
  consent: BankConsent,
): Promise<void> {
  await tx
    .update(connections)
    .set({
      state: 'active',
      consentRef: consent.ref,
      validUntil: consent.validUntil,
      requestHash: null,
      requestExpiresAt: null,
    })
    .where(eq(connections.id, id))
  const before = await tx
    .select()
    .from(accounts)
    .where(eq(accounts.connectionId, id))
  const kept = new Set<string>()
  for (const { ref, stableRef, kind, currency } of consent.accounts) {
    const values = { accountRef: ref, stableRef, kind, currency }
    const known = before.find(
      (a) => stableRef !== null && a.stableRef === stableRef && !kept.has(a.id),
    )
    if (known) {
      kept.add(known.id)
      await tx.update(accounts).set(values).where(eq(accounts.id, known.id))
    } else {
      await tx.insert(accounts).values({ connectionId: id, ...values })
    }
  }
  for (const gone of before.filter((a) => !kept.has(a.id))) {
    await tx.delete(accounts).where(eq(accounts.id, gone.id))
  }
}
