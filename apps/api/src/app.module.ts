import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { LoggerModule } from 'nestjs-pino'
import { loggerParams } from './config/logger'
import { APP_THROTTLERS } from './throttlers'
import { AllExceptionsFilter } from '#/common/filters/all-exceptions.filter'
import { AccountsModule } from '#/accounts/accounts.module'
import { AuthModule } from '#/auth/auth.module'
import { RemoteMcpModule } from '#/auth/oauth/remote-mcp.module'
import { env } from '#/config/env'
import { BudgetsModule } from '#/budgets/budgets.module'
import { SharedBudgetsModule } from '#/shared-budgets/shared-budgets.module'
import { CategoriesModule } from '#/categories/categories.module'
import { CoverageModule } from '#/coverage/coverage.module'
import { CryptoModule } from '#/crypto/crypto.module'
import { CryptoImportsModule } from '#/imports/crypto/crypto-imports.module'
import { DashboardModule } from '#/dashboard/dashboard.module'
import { TodosModule } from '#/dashboard/todos/todos.module'
import { DatabaseModule } from '#/database/database.module'
import { OwnerScopeInterceptor } from '#/database/request-scope/owner-scope.interceptor'
import { AdminModule } from '#/admin/admin.module'
import { EmailAdminModule } from '#/email/email-admin.module'
import { EmailModule } from '#/email/email.module'
import { ForecastModule } from '#/forecast/forecast.module'
import { HealthModule } from '#/health/health.module'
import { ImportsModule } from '#/imports/imports.module'
import { IntegrityModule } from '#/integrity/integrity.module'
import { MonitoringModule } from '#/monitoring/monitoring.module'
import { MonthCloseModule } from '#/month-close/month-close.module'
import { NotificationsModule } from '#/notifications/notifications.module'
import { AlertsModule } from '#/notifications/alerts/alerts.module'
import { OwedModule } from '#/owed/owed.module'
import { InvestmentsModule } from '#/investments/investments.module'
import { PositionsModule } from '#/positions/positions.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { SavingsModule } from '#/savings/savings.module'
import { ReservesModule } from '#/reserves/reserves.module'
import { EnvelopesModule } from '#/envelopes/envelopes.module'
import { PayslipsModule } from '#/payslips/payslips.module'
import { SpendingModule } from '#/spending/spending.module'
import { MoneyFlowModule } from '#/money-flow/money-flow.module'
import { TransactionsModule } from '#/transactions/transactions.module'
import { TransparencyModule } from '#/transparency/transparency.module'
import { TransactionEditModule } from '#/transactions/edit/transaction-edit.module'
import { UserModule } from '#/user/user.module'
import { DataExportModule } from '#/data-export/data-export.module'
import { DocumentsModule } from '#/documents/documents.module'
import { DriveModule } from '#/drive/drive.module'
import { YearReviewModule } from '#/year-review/year-review.module'
import { ModulesModule } from '#/modules/modules.module'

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
    EmailModule,
    EmailAdminModule,
    AdminModule,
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
    TransactionsModule,
    TransactionEditModule,
    OwedModule,
    BudgetsModule,
    SharedBudgetsModule,
    DashboardModule,
    TodosModule,
    SpendingModule,
    MoneyFlowModule,
    YearReviewModule,
    ModulesModule,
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
    // Normalises every unhandled exception into a uniform error envelope.
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
