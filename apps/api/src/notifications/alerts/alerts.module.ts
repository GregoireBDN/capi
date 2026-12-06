import { Module } from '@nestjs/common'
import { BudgetsModule } from '#/budgets/budgets.module'
import { EnvelopesModule } from '#/envelopes/envelopes.module'
import { ForecastModule } from '#/forecast/forecast.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { NotificationsModule } from '../notifications.module'
import { BudgetAlerts } from './budget-alerts'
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
  providers: [BudgetAlerts, SubscriptionAlerts],
})
export class AlertsModule {}
