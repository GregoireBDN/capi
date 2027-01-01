import './load-env'
import 'reflect-metadata'
import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import fastifyCookie from '@fastify/cookie'
import fastifyHelmet from '@fastify/helmet'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module'
import { registerAppContractCheck } from './common/http/app-contract'
import { registerJsonDepthLimit } from './common/http/json-depth'
import { registerNulCharacterCheck } from './common/http/nul-characters'
import { registerNoStoreHeaders } from './common/http/no-store'
import { registerPermissionsPolicy } from './common/http/permissions-policy'
import { registerPublicEdgeFilter } from './common/http/edge'
import { appOrigins, registerSameOriginCheck } from './config/same-origin'
import { CryptoDailyCloseService } from './crypto/daily-close/crypto-daily-close.service'
import { ExpiredInvitationsJob } from '#/admin'
import { UsageRetentionJob } from '#/usage'
import { FeedbackRetentionJob } from '#/feedback'
import { AnnouncementRetentionJob } from '#/announcements'
import { ExpectedChargesJob } from '#/recurring'
import { ContactChargesJob } from '#/owed'
import { FuelMonthsJob } from '#/fuel'
import { GiftCardsJob } from '#/accounts'
import { InvestmentEstimatesJob } from '#/investments'
import { SecurityPricesJob } from '#/positions'
import { NotificationsJob } from '#/notifications'
import { SecurityAlertsJob, registerSecuritySignals } from '#/monitoring'
import { env } from './config/env'
import { createFastifyAdapter } from './config/fastify-adapter'
import { REQUEST_ID_HEADER } from './config/logger'
import { SWAGGER_UI_PATH, setupSwagger } from './config/swagger'
import { DatabaseService } from './database/database.service'
import { rowSecurityProblems } from './database/row-security'
import { registerMultipart } from '#/imports'

/**
 * Daily jobs started with the server: charges (#661), a contact's monthly
 * debts (#1027), fuel month ends (#963), expired gift cards (#941),
 * estimated investment values (#939), securities' closing prices (#1656).
 */
const DAILY_JOBS = [
  ExpectedChargesJob,
  ContactChargesJob,
  FuelMonthsJob,
  GiftCardsJob,
  InvestmentEstimatesJob,
  SecurityPricesJob,
  UsageRetentionJob,
  FeedbackRetentionJob,
  AnnouncementRetentionJob,
]

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    // Request ids and trusted proxies (client IP for rate limits and logs).
    createFastifyAdapter(),
    // Buffer bootstrap logs until the pino logger is wired in below, so even
    // early framework logs go through the structured logger.
    { bufferLogs: true },
  )

  // Route every Nest log (including the framework's own) through pino.
  app.useLogger(app.get(Logger))

  // Echo the correlation id back so callers can quote it when reporting issues.
  const fastify = app.getHttpAdapter().getInstance()
  fastify.addHook('onRequest', (request, reply, done) => {
    reply.header(REQUEST_ID_HEADER, request.id)
    done()
  })

  // Every 401, 403, 429 and 5xx counted for the security alerts (#570).
  registerSecuritySignals(app.getHttpAdapter().getInstance())

  // `Cache-Control: no-store` on every response (see `common/http/no-store.ts`).
  // Helmet sets no caching headers, so nothing conflicts with it.
  registerNoStoreHeaders(app.getHttpAdapter().getInstance())

  // Unsafe requests from a page on another origin (a sibling subdomain's form
  // post with the owner's cookies) get 403 before anything else runs (#179).
  registerSameOriginCheck(app.getHttpAdapter().getInstance())

  // The admin API is not served on the public edge (ADR 0010, #568): 404
  // there, as if it did not exist (`common/http/edge.ts`).
  registerPublicEdgeFilter(fastify, env.EDGE_HEADER_REQUIRED)

  // A phone app too old for this API is told to update, on every route
  // (`common/http/app-contract.ts`, #1500).
  registerAppContractCheck(fastify)

  // Deeply nested JSON bodies get a 400 before validation (#182).
  registerJsonDepthLimit(app.getHttpAdapter().getInstance())

  // A NUL character in a body, query or path parameter gets a 400 naming the
  // field: Postgres refuses it in text, which ended in a 500 (#823).
  registerNulCharacterCheck(app.getHttpAdapter().getInstance())

  await app.register(fastifyCookie)

  // File uploads (bank exports): one file per request, size-limited. Only
  // the import preview reads multipart bodies (`readMultipartUpload`).
  await registerMultipart(app)

  // `Permissions-Policy` (helmet has none); helmet below adds COOP and CORP
  // (`common/http/permissions-policy.ts`, #204).
  registerPermissionsPolicy(app.getHttpAdapter().getInstance())

  // Security headers (CSP, HSTS, X-Frame-Options, etc.). The default CSP is
  // strict: the API only returns JSON, so no inline scripts/styles are needed.
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: [`'self'`],
        baseUri: [`'self'`],
        objectSrc: [`'none'`],
        scriptSrc: [`'self'`],
        styleSrc: [`'self'`],
        imgSrc: [`'self'`, 'data:'],
      },
    },
  })

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )

  // The web app reaches the API through its own origin (`/api` proxy), so
  // browser calls are same-origin; CORS only matters for direct calls from the
  // web origin (e.g. a dev setup without the proxy) and stays limited to it.
  app.enableCors({
    origin: [...appOrigins()],
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    // Expose rate-limit headers so the web client can warn the user before
    // they get blocked (and read the retry delay once they are).
    exposedHeaders: [
      'Retry-After',
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
    ],
  })
  app.setGlobalPrefix('api')

  // Run onModuleDestroy hooks (e.g. draining the Postgres pool) on SIGTERM/SIGINT
  // so the process shuts down cleanly instead of dropping in-flight connections.
  app.enableShutdownHooks()

  // Swagger UI and live OpenAPI document: development only (#180).
  const swagger = setupSwagger(app)

  // Fail closed (ADR 0009, #558): in production, no request is served unless
  // Postgres keeps each user to their own rows.
  const rowSecurity = await rowSecurityProblems(app.get(DatabaseService).db)
  if (rowSecurity.length > 0) {
    const logger = app.get(Logger)
    if (env.NODE_ENV === 'production') {
      logger.error(
        `Refusing to start: row-level security does not hold (${rowSecurity.join('; ')})`,
      )
      await app.close()
      process.exit(1)
    }
    logger.warn(
      `Row-level security does not hold here, as in production it must (${rowSecurity.join('; ')})`,
    )
  }

  const port = env.PORT
  // Fastify listens on localhost unless told otherwise: the Docker image sets
  // HOST=0.0.0.0 so `web` can reach the API on the compose network.
  await app.listen(port, env.HOST)

  const logger = app.get(Logger)
  logger.log(`API running on http://localhost:${port}/api`)
  if (swagger) {
    logger.log(`Swagger UI: http://localhost:${port}/${SWAGGER_UI_PATH}`)
  }

  // Crypto values, one per day (#366): only the running server closes days,
  // never the specs, the spec generator or the scripts.
  if (env.CRYPTO_DAILY_CLOSE_ENABLED) app.get(CryptoDailyCloseService).start()
  // Charges, a contact's monthly debts, fuel months, gift cards (DAILY_JOBS).
  for (const job of DAILY_JOBS) app.get(job).start()
  // Reminders and waiting notifications, every minute (#721).
  app.get(NotificationsJob).start()
  // Invitations never accepted, removed 30 days after they expired (#759).
  app.get(ExpiredInvitationsJob).start()
  // Security counts checked every minute, alerts to the owner's phone (#570).
  app.get(SecurityAlertsJob).start()
}

bootstrap()
