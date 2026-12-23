import {
  BadGatewayException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common'
import { and, eq, gt } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { bankConnectionsTable } from '#/database/schema'
import { type BankConnector, BankConnectorError } from './bank-connector'
import { BankProviders } from './bank-providers'

/** A consent as its provider knows it: a secret, never logged. */
export interface OpenConsent {
  provider: string
  ref: string
}

/** The provider says the consent is over: the user must give it again. */
export class BankConsentEndedException extends ConflictException {
  constructor() {
    super('The bank consent is over')
  }
}

/** Calls to the providers, and what is said when one refuses. */
@Injectable()
export class BankConsents {
  private readonly logger = new Logger(BankConsents.name)

  constructor(
    @Inject(BankProviders) private readonly providers: BankProviders,
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  /** What the provider answers, its failures as HTTP ones, never a 500. */
  async ask<T>(
    connector: BankConnector,
    call: (connector: BankConnector) => Promise<T>,
  ): Promise<T> {
    try {
      return await call(connector)
    } catch (error) {
      if (!(error instanceof BankConnectorError)) throw error
      this.log(connector.provider, error)
      throw httpError(error)
    }
  }

  /**
   * Ends a consent: true once the provider did, or says it is over already;
   * false when it refuses or is no longer set up, which asking again would
   * not change.
   *
   * @throws {ServiceUnavailableException} when it does not answer.
   */
  async endOrRetry(provider: string, ref: string): Promise<boolean> {
    const connector = this.providers.find(provider)
    if (!connector) return false
    try {
      await connector.endConsent(ref)
      return true
    } catch (error) {
      if (!(error instanceof BankConnectorError)) throw error
      if (error.reason === 'consent_ended') return true
      this.log(provider, error)
      if (error.reason === 'refused') return false
      throw httpError(error)
    }
  }

  /** Ends consents Capi already forgot, as far as the providers answer. */
  async end(consents: OpenConsent[]): Promise<void> {
    await Promise.allSettled(
      consents.map(({ provider, ref }) => this.endOrRetry(provider, ref)),
    )
  }

  /** The user's consents still open, read before their account goes. */
  async openOf(userId: string, now = new Date()): Promise<OpenConsent[]> {
    const c = bankConnectionsTable
    const rows = await this.database.db
      .select({ provider: c.provider, ref: c.consentRef })
      .from(c)
      .where(
        and(eq(c.userId, userId), eq(c.state, 'active'), gt(c.validUntil, now)),
      )
    return rows.map(({ provider, ref }) => ({ provider, ref: ref! }))
  }

  private log(provider: string, { reason, providerCode }: BankConnectorError) {
    this.logger.warn({ provider, reason, providerCode }, 'Bank provider failed')
  }
}

function httpError({ reason }: BankConnectorError): HttpException {
  if (reason === 'consent_ended') {
    return new BankConsentEndedException()
  }
  return reason === 'refused'
    ? new BadGatewayException('The bank provider refused')
    : new ServiceUnavailableException('The bank provider does not answer')
}
