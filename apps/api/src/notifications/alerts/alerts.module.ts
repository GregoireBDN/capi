import { Module } from '@nestjs/common'
import { BudgetsModule } from '#/budgets'
import { EnvelopesModule } from '#/envelopes'
import { ForecastModule } from '#/forecast'
import { RecurringModule } from '#/recurring'
import { NotificationsModule } from '../notifications.module'
import { BudgetAlerts } from './budget-alerts'
import { BankConsentAlerts } from './bank-consent-alerts'
import { GiftCardAlerts } from './gift-card-alerts'
import { SubscriptionAlerts } from './subscription-alerts'

/**
 * Budget, balance and subscription notifications (#725): the checks the
 * notifications' clock runs after each import or entry.
 */
@Module({
  imports: [
    NotificationsModule,
    BudgetsModule,
    ForecastModule,
    EnvelopesModule,
    RecurringModule,
  ],
  providers: [
    BudgetAlerts,
    SubscriptionAlerts,
    GiftCardAlerts,
    BankConsentAlerts,
  ],
})
export class AlertsModule {}
