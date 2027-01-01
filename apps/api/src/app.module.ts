import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import {
  AssistantJournalInterceptor,
  AssistantJournalModule,
} from '#/assistant-journal'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'
import { loggerParams } from './config/logger'
import { APP_THROTTLERS } from './throttlers'
import { AllExceptionsFilter } from '#/common/filters/all-exceptions.filter'
import { AccountsModule } from '#/accounts'
import { AssistantModule } from '#/assistant'
import { AuthModule, RemoteMcpModule } from '#/auth'
import { env } from '#/config/env'
import { BankConnectionsModule } from '#/bank-connections'
import { BudgetsModule } from '#/budgets'
import { SharedBudgetsModule } from '#/shared-budgets'
import { CategoriesModule } from '#/categories'
import { CoverageModule } from '#/coverage'
import { CryptoModule } from '#/crypto/crypto.module'
import { CryptoImportsModule } from '#/crypto/imports/crypto-imports.module'
import { DashboardModule, TodosModule } from '#/dashboard'
import { AfterFilingModule } from '#/common/hooks/after-filing'
import { AfterImportModule } from '#/common/hooks/after-import'
import { DatabaseModule } from '#/database/database.module'
import { OwnerScopeInterceptor } from '#/database/request-scope/owner-scope.interceptor'
import { AdminModule, EmailAdminModule } from '#/admin'
import { UsageModule } from '#/usage'
import { TestersReportModule } from '#/testers-report'
import { FeedbackModule } from '#/feedback'
import { AnnouncementsModule } from '#/announcements'
import { EmailModule } from '#/email'
import { ForecastModule } from '#/forecast'
import { HealthModule } from '#/health'
import { ImportsModule } from '#/imports/imports.module'
import { IntegrityModule } from '#/integrity'
import { MonitoringModule } from '#/monitoring'
import { MonthCloseModule } from '#/month-close'
import { NotificationsModule, AlertsModule } from '#/notifications'
import { OwedModule } from '#/owed/owed.module'
import { FuelModule } from '#/fuel'
import { InvestmentsModule } from '#/investments/investments.module'
import { PositionsModule } from '#/positions'
import { RecurringModule } from '#/recurring'
import { SavingsModule } from '#/savings'
import { ReservesModule } from '#/reserves'
import { EnvelopesModule } from '#/envelopes'
import { PayslipsModule } from '#/payslips'
import { SpendingModule } from '#/spending'
import { MoneyFlowModule } from '#/money-flow'
import { ExampleModule } from '#/example'
import { WelcomeModule } from '#/welcome'
import { TransactionEditModule } from '#/transaction-edit'
import { TransactionMergeModule } from '#/transaction-merge'
import { TransactionsModule } from '#/transactions'
import { CaptureModule } from '#/capture'
import { TransparencyModule } from '#/transparency'
import { UserModule } from '#/user'
import { DataExportModule } from '#/data-export'
import { DocumentsModule } from '#/documents'
import { DriveModule } from '#/drive'
import { YearReviewModule } from '#/year-review'
import { ModulesModule } from '#/modules'

@Module({
  imports: [
    // Structured JSON logging with a per-request correlation id (see logger.ts).
    LoggerModule.forRoot(loggerParams),
    // Rate limiting: per address, per access token and per signed-in user
    // (throttlers.ts); routes tighten it with @Throttle() or
    // @ThrottlePerAccount().
    ThrottlerModule.forRoot({
      throttlers: APP_THROTTLERS,
    }),
    DatabaseModule,
    AfterFilingModule,
    AfterImportModule,
    EmailModule,
    EmailAdminModule,
    AdminModule,
    UsageModule,
    FeedbackModule,
    AnnouncementsModule,
    TestersReportModule,
    TransparencyModule,
    NotificationsModule,
    AlertsModule,
    MonitoringModule,
    UserModule,
    DataExportModule,
    DocumentsModule,
    DriveModule,
    AuthModule,
    // Remote MCP access (#78): no route at all unless REMOTE_MCP_ENABLED=true.
    RemoteMcpModule.register(env.remoteMcp.enabled),
    HealthModule,
    CategoriesModule,
    AccountsModule,
    ImportsModule,
    BankConnectionsModule,
    TransactionsModule,
    CaptureModule,
    TransactionEditModule,
    TransactionMergeModule,
    OwedModule,
    FuelModule,
    BudgetsModule,
    SharedBudgetsModule,
    DashboardModule,
    TodosModule,
    SpendingModule,
    MoneyFlowModule,
    WelcomeModule,
    ExampleModule,
    YearReviewModule,
    ModulesModule,
    AssistantModule,
    AssistantJournalModule,
    InvestmentsModule,
    PositionsModule,
    RecurringModule,
    CryptoModule,
    CryptoImportsModule,
    ForecastModule,
    SavingsModule,
    ReservesModule,
    EnvelopesModule,
    PayslipsModule,
    MonthCloseModule,
    IntegrityModule,
    CoverageModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Each authenticated request in its user's transaction (ADR 0009, #557).
    { provide: APP_INTERCEPTOR, useClass: OwnerScopeInterceptor },
    // The assistants' journal (#1058), inside the user's transaction: after
    // `OwnerScopeInterceptor`, so it runs within it.
    { provide: APP_INTERCEPTOR, useClass: AssistantJournalInterceptor },
    // Normalises every unhandled exception into a uniform error envelope.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
